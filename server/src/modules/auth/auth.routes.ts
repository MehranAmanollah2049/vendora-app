import { Router } from "express";

import { authenticate, authOf } from "../../middleware/authenticate.js";
import { noStore } from "../../middleware/no-store.js";
import { rateLimit } from "../../middleware/rate-limit.js";
import { validate } from "../../middleware/validate.js";
import {
  checkResetLinkController,
  csrfController,
  forgotPasswordController,
  getCodeController,
  loginController,
  logoutController,
  meController,
  refreshController,
  resendCodeController,
  resetPasswordController,
  signupController,
  telegramController,
  updateMeController,
  verifyCodeController,
} from "./auth.controller.js";
import {
  forgotPasswordBody,
  loginBody,
  resetLinkBody,
  resetPasswordBody,
  signupBody,
  telegramBody,
  updateMeBody,
  verifyCodeBody,
  recoveryCodeBody,
  addPasskeyBody,
  passkeySignInBody,
  renamePasskeyBody,
  changeEmailBody,
  changePasswordBody,
  uploadImageQuery,
  type ForgotPasswordBody,
  type LoginBody,
  type SignupBody,
} from "./auth.schemas.js";
import {
  googleCallbackController,
  googleErrorRedirect,
  googleLinkStartController,
  googleStartController,
} from "./google.controller.js";
import { imageUpload } from "../uploads/upload.middleware.js";
import {
  changeEmailController,
  changePasswordController,
  confirmEmailController,
  connectTelegramController,
  disconnectController,
  endSessionController,
  logoutAllController,
  securityController,
  sessionsController,
  uploadImageController,
  uploadKindGuard,
} from "./account.controller.js";
import {
  addPasskeyController,
  passkeyOptionsController,
  passkeySignInController,
  passkeySignInOptionsController,
  passkeysController,
  recoveryCodesController,
  removePasskeyController,
  renamePasskeyController,
  twoFactorDisableController,
  twoFactorEnableController,
  twoFactorSetupController,
  verifyCodeStepController,
  verifyEmailStepController,
  verifyPasskeyOptionsController,
  verifyPasskeyStepController,
  verifyRecoveryStepController,
} from "./two-factor.controller.js";
import { requireVerified } from "../../middleware/require-verified.js";

const QUARTER_HOUR = 15 * 60;

/** Slows trying many accounts from one place. */
const loginPerIp = rateLimit({
  name: "login:ip",
  limit: 30,
  windowSeconds: QUARTER_HOUR,
});
/** Slows guessing one account's password. After `validate`, so the email's
 * spellings share one counter. */
const loginPerAccount = rateLimit(
  { name: "login:ip-email", limit: 5, windowSeconds: 60 },
  (req) => `${req.ip ?? ""}|${(req.body as LoginBody).email}`,
);
const signupPerIp = rateLimit({
  name: "signup:ip",
  limit: 10,
  windowSeconds: 60 * 60,
});
/** Keeps strangers from filling someone's inbox with sign-up emails. */
const signupPerEmail = rateLimit(
  { name: "signup:email", limit: 3, windowSeconds: 60 * 60 },
  (req) => (req.body as SignupBody).email,
);
/** On top of the 5 tries each code allows. */
const codeVerifyPerIp = rateLimit({
  name: "code-verify:ip",
  limit: 10,
  windowSeconds: QUARTER_HOUR,
});
/** Both Google routes share one counter: each callback costs a call to
 * Google's token endpoint. */
const googlePerIp = rateLimit({
  name: "google:ip",
  limit: 20,
  windowSeconds: QUARTER_HOUR,
});
const forgotPerIp = rateLimit({
  name: "forgot:ip",
  limit: 10,
  windowSeconds: 60 * 60,
});
/** Keeps strangers from filling someone's inbox with reset links. Answers the
 * same whether or not the email has an account. */
const forgotPerEmail = rateLimit(
  { name: "forgot:email", limit: 3, windowSeconds: 60 * 60 },
  (req) => (req.body as ForgotPasswordBody).email,
);
/** Opening a reset link and saving the password share one counter, so the
 * limit is twice inventory-app's 10. */
const resetPerIp = rateLimit({
  name: "reset:ip",
  limit: 20,
  windowSeconds: QUARTER_HOUR,
});
/** Per signed-in user, after `authenticate`. */
const perUser = (name: string, limit: number, windowSeconds: number) =>
  rateLimit({ name, limit, windowSeconds }, (req) => authOf(req).user.id);
/** Slows guessing the current password from a stolen session. */
const passwordChangePerUser = perUser("password-change:user", 5, QUARTER_HOUR);
/** Each one emails someone. */
const emailChangePerUser = perUser("email-change:user", 5, 60 * 60);
const uploadPerUser = perUser("upload:user", 30, 60 * 60);
/** Slows guessing app codes or the password from a stolen session. */
// 2 minutes (owner, 2026-12-25): a mistyped code shouldn't lock anyone out
// for long.
const twoFactorPerUser = perUser("two-factor:user", 10, 2 * 60);
const passkeyPerUser = perUser("passkey:user", 20, 60 * 60);
/** Options only hand out a one-time challenge, and the client fetches them
 * ahead (iOS opens the passkey prompt only straight after a tap): looser than
 * adding one. */
const passkeyOptionsPerUser = perUser("passkey-options:user", 60, 10 * 60);
// Per IP: phones behind one carrier IP share it, and a login page fetches
// for its buttons and the field's suggestions.
const passkeyOptionsPerIp = rateLimit({
  name: "passkey-options:ip",
  limit: 300,
  windowSeconds: 10 * 60,
});
/** Profile changes need a recent check (PRD §5). */
const verified = requireVerified();

const refreshPerIp = rateLimit({
  name: "refresh:ip",
  limit: 30,
  windowSeconds: 60,
});

export const authRoutes = Router();

authRoutes.use(["/auth", "/me"], noStore);

// Login, sign-up, Telegram, the code steps, password reset and refresh are exempt from the CSRF token (no usable
// session in the browser yet); `checkOrigin` still covers them. `authenticate`
// checks the token on the rest.
authRoutes.post(
  "/auth/login",
  validate({ body: loginBody }),
  loginPerIp,
  loginPerAccount,
  loginController,
);
authRoutes.post(
  "/auth/signup",
  validate({ body: signupBody }),
  signupPerIp,
  signupPerEmail,
  signupController,
);
/** The code steps are anonymous: counted per IP on top of each challenge's own
 * limits. */
const codeReadPerIp = rateLimit({
  name: "code-read:ip",
  limit: 60,
  windowSeconds: 60,
});
const resendPerIp = rateLimit({
  name: "code-resend:ip",
  limit: 20,
  windowSeconds: QUARTER_HOUR,
});
authRoutes.get("/auth/code", codeReadPerIp, getCodeController);
authRoutes.post(
  "/auth/code/verify",
  codeVerifyPerIp,
  validate({ body: verifyCodeBody }),
  verifyCodeController("code"),
);
// The app-code step with a recovery code; the same tries and limit.
authRoutes.post(
  "/auth/code/recovery",
  codeVerifyPerIp,
  validate({ body: recoveryCodeBody }),
  verifyCodeController("recovery"),
);
// Passkey sign-in: anonymous like login, and the answer counted with it.
authRoutes.post(
  "/auth/passkey/options",
  passkeyOptionsPerIp,
  passkeySignInOptionsController,
);
authRoutes.post(
  "/auth/passkey",
  loginPerIp,
  validate({ body: passkeySignInBody }),
  passkeySignInController,
);
// Also limited by the challenge itself and the per-email code limit.
authRoutes.post("/auth/code/resend", resendPerIp, resendCodeController);
// Google sign-in: page navigations, so GETs that answer with redirects. Not
// CSRF-checked: the callback is protected by `state`, and the start only sets
// a cookie and leaves for Google.
authRoutes.get("/auth/google", googlePerIp, googleStartController);
// Connecting Google from the profile starts signed in (PRD §12.6).
authRoutes.get(
  "/auth/google/link",
  googlePerIp,
  authenticate,
  googleLinkStartController,
);
authRoutes.get("/auth/google/callback", googlePerIp, googleCallbackController);
authRoutes.use("/auth/google", googleErrorRedirect);
// Telegram sign-in: anonymous like login, and counted with it.
authRoutes.post(
  "/auth/telegram",
  loginPerIp,
  validate({ body: telegramBody }),
  telegramController,
);
// Password reset: anonymous, so no CSRF token. The token travels in the body,
// which is never logged, not in a URL.
authRoutes.post(
  "/auth/forgot-password",
  validate({ body: forgotPasswordBody }),
  forgotPerIp,
  forgotPerEmail,
  forgotPasswordController,
);
authRoutes.post(
  "/auth/reset-password/check",
  resetPerIp,
  validate({ body: resetLinkBody }),
  checkResetLinkController,
);
authRoutes.post(
  "/auth/reset-password",
  resetPerIp,
  validate({ body: resetPasswordBody }),
  resetPasswordController,
);
// The emailed link that confirms a new email: works in any browser, signed
// in or not, so it is anonymous like the reset link.
authRoutes.post(
  "/auth/verify-email",
  resetPerIp,
  validate({ body: resetLinkBody }),
  confirmEmailController,
);
authRoutes.post("/auth/refresh", refreshPerIp, refreshController);
authRoutes.get("/auth/csrf", authenticate, csrfController);
authRoutes.post("/auth/logout", authenticate, logoutController);
// Signing other devices out asks for the check too (owner, 2026-12-25): a
// stranger holding one session can't throw the owner out of the others.
authRoutes.post(
  "/auth/logout-all",
  authenticate,
  verified,
  logoutAllController,
);

authRoutes.get("/me", authenticate, meController);
authRoutes.patch(
  "/me",
  authenticate,
  validate({ body: updateMeBody }),
  // The language switcher saves the locale here on every page: no check.
  requireVerified((req) => Object.keys(req.body as object).join() === "locale"),
  updateMeController,
);

// Profile & security (PRD §12.6).
authRoutes.get("/me/security", authenticate, securityController);
authRoutes.patch(
  "/me/password",
  authenticate,
  passwordChangePerUser,
  validate({ body: changePasswordBody }),
  verified,
  changePasswordController,
);
authRoutes.post(
  "/me/email",
  authenticate,
  emailChangePerUser,
  validate({ body: changeEmailBody }),
  verified,
  changeEmailController,
);
authRoutes.get("/me/sessions", authenticate, sessionsController);
authRoutes.delete(
  "/me/sessions/:id",
  authenticate,
  verified,
  endSessionController,
);
authRoutes.post(
  "/me/telegram",
  authenticate,
  validate({ body: telegramBody }),
  verified,
  connectTelegramController,
);
authRoutes.delete(
  "/me/telegram",
  authenticate,
  verified,
  disconnectController("telegram"),
);
authRoutes.delete(
  "/me/google",
  authenticate,
  verified,
  disconnectController("google"),
);
authRoutes.post(
  "/me/two-factor/setup",
  authenticate,
  twoFactorPerUser,
  verified,
  twoFactorSetupController,
);
authRoutes.post(
  "/me/two-factor",
  authenticate,
  twoFactorPerUser,
  validate({ body: verifyCodeBody }),
  verified,
  twoFactorEnableController,
);
authRoutes.post(
  "/me/two-factor/disable",
  authenticate,
  verified,
  twoFactorDisableController,
);
authRoutes.post(
  "/me/two-factor/recovery-codes",
  authenticate,
  verified,
  recoveryCodesController,
);
authRoutes.get("/me/passkeys", authenticate, passkeysController);
authRoutes.post(
  "/me/passkeys/options",
  authenticate,
  passkeyOptionsPerUser,
  verified,
  passkeyOptionsController,
);
authRoutes.post(
  "/me/passkeys",
  authenticate,
  passkeyPerUser,
  validate({ body: addPasskeyBody }),
  verified,
  addPasskeyController,
);
authRoutes.patch(
  "/me/passkeys/:id",
  authenticate,
  validate({ body: renamePasskeyBody }),
  verified,
  renamePasskeyController,
);
authRoutes.delete(
  "/me/passkeys/:id",
  authenticate,
  verified,
  removePasskeyController,
);
// The check itself: per user, like the app codes it takes.
authRoutes.post(
  "/me/verify",
  authenticate,
  twoFactorPerUser,
  validate({ body: verifyCodeBody }),
  verifyCodeStepController,
);
authRoutes.post(
  "/me/verify/recovery",
  authenticate,
  twoFactorPerUser,
  validate({ body: recoveryCodeBody }),
  verifyRecoveryStepController,
);
authRoutes.post(
  "/me/verify/email",
  authenticate,
  emailChangePerUser,
  verifyEmailStepController,
);
authRoutes.post(
  "/me/verify/passkey/options",
  authenticate,
  passkeyOptionsPerUser,
  verifyPasskeyOptionsController,
);
authRoutes.post(
  "/me/verify/passkey",
  authenticate,
  twoFactorPerUser,
  validate({ body: passkeySignInBody }),
  verifyPasskeyStepController,
);
// The file is read only after the person is known.
authRoutes.post(
  "/uploads/images",
  noStore,
  authenticate,
  validate({ query: uploadImageQuery }),
  uploadKindGuard,
  uploadPerUser,
  imageUpload,
  uploadImageController,
);
