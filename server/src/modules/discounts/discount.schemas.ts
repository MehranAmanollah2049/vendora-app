import { z } from "zod";

/** Typed by hand: any case, spaces around it. */
export const discountCode = z.string().trim().toUpperCase().min(1).max(40);

export const discountBody = z.strictObject({ code: discountCode });
export type DiscountBody = z.infer<typeof discountBody>;
