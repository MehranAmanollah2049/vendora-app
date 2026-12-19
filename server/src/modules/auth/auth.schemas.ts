import { z } from "zod";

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

/** `POST /auth/code/verify`: exactly 6 digits. */
export const verifyCodeBody = z.strictObject({
  code: z
    .string("Enter the code")
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit code"),
});

export type VerifyCodeBody = z.infer<typeof verifyCodeBody>;
