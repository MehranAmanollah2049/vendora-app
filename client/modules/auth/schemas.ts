import { z } from "zod";

// Mirrors the server's sign-in rules; the server stays authoritative.
// Messages are keys of `auth.fields`, translated where they show.
export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "emailMissing")
    .max(254, "emailInvalid")
    .pipe(z.email("emailInvalid")),
  password: z.string().min(1, "passwordMissing").max(128, "passwordLong"),
});

export type LoginValues = z.input<typeof loginSchema>;

/** Letters and digits of any script, like the server. */
const mixed = (password: string) =>
  /\p{L}/u.test(password) && /\p{Nd}/u.test(password);

/** The rules of every new password (PRD §5). Only the server knows the common
 * ones. */
export const newPassword = z
  .string()
  .min(8, "passwordShort")
  .max(128, "passwordLong")
  .refine(mixed, "passwordMix");

/** 0 (empty) to 4 (strong): one point each for length, letters with numbers, a
 * symbol, and 12 or more characters. */
export function passwordStrength(password: string): number {
  if (!password) return 0;
  const points = [
    password.length >= 8,
    mixed(password),
    /[^\p{L}\p{Nd}]/u.test(password),
    password.length >= 12,
  ];
  return Math.max(1, points.filter(Boolean).length);
}

export const signupSchema = z
  .object({
    name: z.string().trim().min(2, "nameMissing").max(80, "nameLong"),
    email: loginSchema.shape.email,
    password: newPassword,
  })
  .refine(
    ({ email, password }) => password.toLowerCase() !== email.toLowerCase(),
    { path: ["password"], message: "passwordIsEmail" },
  );

export type SignupValues = z.input<typeof signupSchema>;

export const forgotSchema = loginSchema.pick({ email: true });

export type ForgotValues = z.input<typeof forgotSchema>;

/** A new password for the account `email`, typed twice. */
export const resetSchema = (email: string) =>
  z
    .object({
      password: newPassword.refine(
        (password) => password.toLowerCase() !== email.toLowerCase(),
        "passwordIsEmail",
      ),
      confirm: z.string().min(1, "confirmMissing"),
    })
    .refine(({ password, confirm }) => !confirm || confirm === password, {
      path: ["confirm"],
      message: "confirmMismatch",
      // Also while the password itself breaks a rule.
      when: () => true,
    });

export type ResetValues = z.input<ReturnType<typeof resetSchema>>;
