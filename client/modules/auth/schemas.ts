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
