import { z } from "zod";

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

/** `POST /auth/code/verify`: exactly 6 digits. */
export const verifyCodeBody = z.strictObject({
  code: z
    .string("Enter the code")
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit code"),
});

export type VerifyCodeBody = z.infer<typeof verifyCodeBody>;
