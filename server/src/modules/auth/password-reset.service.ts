// Forgot / reset password (PRD §5). The emailed link sets a new password and
// signs the account out everywhere; the person then signs in again.
import { getEnv } from "../../config/env.js";
import { afterCommit, inTransaction } from "../../lib/after-commit.js";
import { afterResponse } from "../../lib/after-response.js";
import { sendMail } from "../../lib/drivers/mail.js";
import { realtime } from "../../lib/drivers/realtime.js";
import { passwordResetEmail } from "../../lib/email-templates.js";
import { AppError, ValidationError } from "../../lib/errors.js";
import type { Locale } from "../../lib/locale.js";
import { passwordProblem } from "../../lib/password-policy.js";
import { hashPassword } from "../../lib/password.js";
import { notify } from "../notifications/notification.service.js";
import { userChannel } from "../realtime/realtime.service.js";
import { User, type UserDocument } from "../users/user.model.js";
import type { ResetPasswordBody } from "./auth.schemas.js";
import {
  consumeToken,
  findLiveToken,
  issueOneTimeToken,
} from "./one-time-token.service.js";
import { revokeUserSessions } from "./session.service.js";

/** One answer for unknown, expired, used and superseded links. */
export class InvalidResetLinkError extends AppError {
  constructor() {
    super(
      404,
      "TOKEN_INVALID_OR_EXPIRED",
      "This reset link is invalid or has expired",
    );
  }
}

/**
 * `POST /auth/forgot-password`. Returns at once, the same way for every
 * email: the lookup and the email happen after the response, so neither the
 * answer nor its timing shows whether the account exists. Only active
 * accounts get a link; one made with Google gets its first password this way.
 */
export function requestPasswordReset(email: string, locale: Locale): void {
  afterResponse("password reset email", async () => {
    const user = await User.findOne({ email, status: "active" });
    if (!user) return;
    const token = await issueOneTimeToken("password_reset", user._id);
    const prefix = locale === "en" ? "" : `/${locale}`;
    const url = new URL(`${prefix}/reset-password`, getEnv().APP_URL);
    url.searchParams.set("token", token);
    await sendMail({
      to: user.email,
      ...passwordResetEmail(url.href, locale),
    });
  });
}

/** The account behind a live reset link. `POST /auth/reset-password/check`
 * answers its email, so the page can say whose password it sets. */
export async function userForResetLink(token: string): Promise<UserDocument> {
  const record = await findLiveToken("password_reset", token);
  const user =
    record && (await User.findOne({ _id: record.userId, status: "active" }));
  if (!user) throw new InvalidResetLinkError();
  return user;
}

/** `POST /auth/reset-password`: sets the new password and ends every Session.
 * The link works once; a refused password doesn't spend it. */
export async function resetPassword(input: ResetPasswordBody): Promise<void> {
  const owner = await userForResetLink(input.token);
  const problem = passwordProblem(input.password, owner.email);
  if (problem) throw new ValidationError({ password: problem });
  const passwordHash = await hashPassword(input.password);

  // All or nothing. Of two requests with the same link, only one finds it
  // live; whoever knew the old password is signed out with the change.
  const now = new Date();
  await inTransaction(async (session) => {
    if (!(await consumeToken("password_reset", input.token, session, now))) {
      throw new InvalidResetLinkError();
    }
    const updated = await User.findOneAndUpdate(
      { _id: owner._id, status: "active" },
      {
        // The link came by email, so the mailbox is proven too.
        $set: { passwordHash, emailVerifiedAt: owner.emailVerifiedAt ?? now },
      },
      { session },
    );
    if (!updated) throw new InvalidResetLinkError();
    await revokeUserSessions(owner._id, "password_changed", session, now);
    // Signed-in devices recheck `/me` and sign out on the spot.
    afterCommit(session, "sessions ended event", () =>
      realtime().publish(userChannel(owner._id), "me.updated", {}),
    );
    afterCommit(session, "password reset notification", () =>
      notify(owner._id, {
        category: "security",
        type: "password.reset",
        params: {},
        link: "/account/profile",
      }),
    );
  });
}
