import { z } from "zod";

import { toAsciiDigits } from "~/lib/numbers";

/** "+964 (750) 000-0101" or "00964…" → "+9647500000101". */
export const toE164 = (text: string) =>
  toAsciiDigits(text)
    .replace(/[\s().-]/g, "")
    .replace(/^00/, "+");

const required = z.string().trim().min(1);
const optional = z
  .string()
  .trim()
  .transform((text) => text || undefined);

/** PRD §3.20. The form words the errors itself, one per field. */
export const addressSchema = z.object({
  /** Empty: "Other" without a name of its own. */
  label: z
    .string()
    .trim()
    .transform((text) => text || "Other"),
  recipientName: required,
  phone: z
    .string()
    .transform(toE164)
    .pipe(z.string().regex(/^\+[1-9]\d{6,14}$/)),
  country: required,
  city: required,
  line1: required,
  line2: optional,
  postalCode: optional,
  /** Until the pin is placed there is none. */
  location: z
    .object({ lat: z.number(), lng: z.number() })
    .nullable()
    .refine((point) => point !== null),
  isDefault: z.boolean(),
});
export type AddressValues = z.input<typeof addressSchema>;
export type AddressOutput = z.output<typeof addressSchema>;
