import { z } from "zod";

import { toE164 } from "~/modules/addresses/schemas";

const required = z.string().trim().min(1);

/** "Morgan Audio" → "morgan-audio", as the server makes it (PRD §4.23). */
export const slugify = (name: string) =>
  name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** PRD §3.14, the seller payload. The form words the errors itself. */
export const sellerSchema = z.object({
  storeName: z.string().trim().min(2).max(60),
  description: required.max(1000),
  businessType: z.enum(["individual", "company"]),
  email: z.email(),
  phone: z
    .string()
    .transform(toE164)
    .pipe(z.string().regex(/^\+[1-9]\d{6,14}$/)),
  country: required,
  city: required,
  line1: required,
});
export type SellerValues = z.input<typeof sellerSchema>;
export type SellerOutput = z.output<typeof sellerSchema>;
