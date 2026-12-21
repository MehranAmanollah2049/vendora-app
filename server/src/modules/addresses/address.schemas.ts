import { z } from "zod";

import { COUNTRIES } from "../geo/countries.js";

const text = (max: number) => z.string().trim().min(1).max(max);

/** Adding and editing: the form always sends the whole address (PRD §3.20). */
export const addressBody = z.strictObject({
  label: text(40),
  recipientName: text(80),
  phone: z
    .string()
    .regex(/^\+[1-9]\d{6,14}$/, "Must be a phone number with country code"),
  country: z.enum(COUNTRIES, "Must be a country code"),
  city: text(80),
  line1: text(200),
  line2: text(200).optional(),
  postalCode: text(20).optional(),
  location: z.strictObject({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
  }),
  isDefault: z.boolean(),
});
export type AddressBody = z.infer<typeof addressBody>;

export const addressParams = z.strictObject({
  id: z.string().regex(/^[0-9a-f]{24}$/i, "Must be an id"),
});
export type AddressParams = z.infer<typeof addressParams>;
