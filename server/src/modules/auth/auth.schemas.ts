import { z } from "zod";

import { API_BASE_PATH } from "../../config/api.js";
import { LOCAL_FILE_NAME } from "../../lib/drivers/storage.js";
import { LOCALES } from "../../lib/locale.js";
import { passwordProblem } from "../../lib/password-policy.js";

/**
 * Sign-in input. The password policy is NOT applied here: it governs new
 * passwords only. The 128-character cap keeps argon2 from hashing huge
 * inputs.
 */
export const loginBody = z.strictObject({
  email: z
    .string("Enter your email")
    .trim()
    .toLowerCase()
    .max(254, "Email is too long")
    .pipe(z.email("Enter a valid email")),
  password: z
    .string("Enter your password")
    .min(1, "Enter your password")
    .max(128, "Password is too long"),
});

export type LoginBody = z.infer<typeof loginBody>;

/**
 * `POST /auth/signup`. Strict like every input, so a `role` or `storeId` is
 * rejected, never used. The password policy needs the email, so it covers
 * the whole body.
 */
export const signupBody = z
  .strictObject({
    name: z
      .string("Enter your name")
      .trim()
      .min(2, "Name must be at least 2 characters")
      .max(80, "Name must be at most 80 characters"),
    email: loginBody.shape.email,
    password: z.string("Enter a password"),
  })
  .superRefine(({ email, password }, ctx) => {
    const message = passwordProblem(password, email);
    if (message) ctx.addIssue({ code: "custom", path: ["password"], message });
  });

export type SignupBody = z.infer<typeof signupBody>;

/** `POST /auth/forgot-password`. */
export const forgotPasswordBody = z.strictObject({
  email: loginBody.shape.email,
});

export type ForgotPasswordBody = z.infer<typeof forgotPasswordBody>;

/** `POST /auth/reset-password/check`: the token of an emailed link. Any
 * string, so a mangled link answers like an expired one. */
export const resetLinkBody = z.strictObject({
  token: z.string().max(256),
});

export type ResetLinkBody = z.infer<typeof resetLinkBody>;

/** `POST /auth/reset-password`. The service applies the password policy,
 * which needs the account's email. */
export const resetPasswordBody = resetLinkBody.extend({
  password: z.string("Enter a password").max(128, "Use at most 128 characters"),
});

export type ResetPasswordBody = z.infer<typeof resetPasswordBody>;

/** `POST /auth/code/verify`: exactly 6 digits. */
export const verifyCodeBody = z.strictObject({
  code: z
    .string("Enter the code")
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit code"),
});

export type VerifyCodeBody = z.infer<typeof verifyCodeBody>;

/** A recovery code (`k7d2m-q4xa9`); case, spaces and dashes are ignored. */
const recoveryCode = z
  .string("Enter a recovery code")
  .trim()
  .regex(/^[a-z2-7][a-z2-7 -]{8,18}[a-z2-7]$/i, "Enter a recovery code");

export const recoveryCodeBody = z.strictObject({ recoveryCode });
export type RecoveryCodeBody = z.infer<typeof recoveryCodeBody>;

/** `GET /auth/google`, a page navigation: a bad or repeated parameter falls
 * back instead of answering an error, and strays are ignored. `returnTo` is
 * checked by `safeReturnTo`. */
export const googleStartQuery = z.object({
  returnTo: z.unknown().optional(),
  locale: z.enum(LOCALES).catch("en"),
});

/** `GET /auth/google/callback`: Google adds parameters of its own (`scope`,
 * `authuser`…), so unknown keys are ignored. Repeated keys (arrays) fail the
 * parse and end the flow. */
export const googleCallbackQuery = z.object({
  code: z.string().min(1).max(2048).optional(),
  state: z.string().min(1).max(256).optional(),
  error: z.string().max(256).optional(),
});

export type GoogleCallbackQuery = z.infer<typeof googleCallbackQuery>;

/** `POST /auth/telegram`: the ID token Telegram's popup gave the page. */
export const telegramBody = z.strictObject({
  idToken: z.string().min(1).max(4096),
});

export type TelegramBody = z.infer<typeof telegramBody>;

/** A photo this server stored (`POST /uploads/images`), never a link to
 * another site. Both storage drivers use this URL. */
export const STORED_IMAGE_URL = new RegExp(
  `^${API_BASE_PATH}/uploads/${LOCAL_FILE_NAME.source.slice(1)}`,
);

/** `PATCH /me`: any of the profile's own fields. */
export const updateMeBody = z
  .strictObject({
    name: signupBody.shape.name.optional(),
    locale: z.enum(LOCALES).optional(),
    avatarUrl: z
      .string()
      .regex(STORED_IMAGE_URL, "Upload the photo first")
      .nullable()
      .optional(),
  })
  .refine((body) => Object.keys(body).length > 0, "Nothing to change");

export type UpdateMeBody = z.infer<typeof updateMeBody>;

/** `PATCH /me/password`. The policy needs the account's email, so the
 * service applies it to `newPassword`; the current one is only capped, like
 * at sign-in. */
export const changePasswordBody = z.strictObject({
  currentPassword: loginBody.shape.password,
  newPassword: z
    .string("Enter a new password")
    .max(128, "Use at most 128 characters"),
});

export type ChangePasswordBody = z.infer<typeof changePasswordBody>;

/** `POST /me/email`. */
export const changeEmailBody = z.strictObject({
  newEmail: loginBody.shape.email,
});

export type ChangeEmailBody = z.infer<typeof changeEmailBody>;

/** `POST /uploads/images?kind=`. */
export const uploadImageQuery = z.strictObject({
  kind: z.enum(["avatar", "product", "logo", "banner", "story"]),
});
export type UploadImageQuery = z.infer<typeof uploadImageQuery>;

// Passkeys: what `PublicKeyCredential.toJSON()` gives (base64url fields).
// The inner `response` takes the fields browsers add over time.
const b64url = z
  .string()
  .max(16_384)
  .regex(/^[A-Za-z0-9_-]*$/, "Must be base64url");
const credentialFields = {
  id: b64url.min(1).max(1_024),
  rawId: b64url.min(1).max(1_024),
  type: z.literal("public-key"),
  clientExtensionResults: z.record(z.string(), z.unknown()),
  authenticatorAttachment: z.enum(["platform", "cross-platform"]).optional(),
};

export const addPasskeyBody = z.strictObject({
  response: z.strictObject({
    ...credentialFields,
    response: z.looseObject({
      clientDataJSON: b64url,
      attestationObject: b64url,
      transports: z.array(z.string().max(32)).max(10).optional(),
    }),
  }),
});

export const passkeySignInBody = z.strictObject({
  response: z.strictObject({
    ...credentialFields,
    response: z.looseObject({
      clientDataJSON: b64url,
      authenticatorData: b64url,
      signature: b64url,
      userHandle: b64url.optional(),
    }),
  }),
});

export const renamePasskeyBody = z.strictObject({
  name: z.string("Enter a name").trim().min(1, "Enter a name").max(60),
});
