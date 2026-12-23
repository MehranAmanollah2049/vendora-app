import { z } from "zod";

export const DASHBOARD_DAYS = [7, 30] as const;

export const dashboardQuery = z.strictObject({
  days: z.coerce
    .number()
    .pipe(z.union(DASHBOARD_DAYS.map((d) => z.literal(d))))
    .default(30),
});
export type DashboardQuery = z.infer<typeof dashboardQuery>;

const objectId = z.string().regex(/^[0-9a-f]{24}$/i, "Must be an id");

export const catalogQuery = z.strictObject({
  q: z.string().trim().min(2, "Enter at least 2 letters").max(100),
  category: z
    .string()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    .optional(),
});
export type CatalogQuery = z.infer<typeof catalogQuery>;

export const productParams = z.strictObject({ id: objectId });

export const addVariantBody = z.strictObject({
  /** One option value per axis; without the color axis when `color` is set. */
  attrs: z.record(z.string().regex(/^[a-z][a-z0-9_]*$/), z.string().max(60)),
  color: z
    .strictObject({
      name: z
        .string()
        .trim()
        .min(2, "Use 2–24 characters")
        .max(24, "Use 2–24 characters")
        .regex(/[a-z]/i, "Use Latin letters"),
      hex: z.string().regex(/^#[0-9A-F]{6}$/i, "Use a code like #2E6B4F"),
    })
    .optional(),
});
export type AddVariantInput = z.infer<typeof addVariantBody>;

/** Cents. */
const MAX_PRICE = 100_000_00;

const newOffer = z
  .strictObject({
    variantId: objectId,
    price: z.number().int().min(1).max(MAX_PRICE),
    salePrice: z.number().int().min(1).optional(),
    saleEndsAt: z.coerce.date().optional(),
    stock: z.number().int().min(0).max(100_000),
    warrantyMonths: z.number().int().min(0).max(60),
    shipsInDays: z.number().int().min(0).max(30),
    note: z.string().trim().max(200).optional(),
  })
  .refine((o) => o.salePrice === undefined || o.salePrice < o.price, {
    path: ["salePrice"],
    message: "Lower than the price",
  })
  .refine((o) => o.saleEndsAt === undefined || o.salePrice !== undefined, {
    path: ["saleEndsAt"],
    message: "Only with a sale price",
  });

export const newOffersBody = z.strictObject({
  offers: z
    .array(newOffer)
    .min(1)
    .max(50)
    .refine((all) => new Set(all.map((o) => o.variantId)).size === all.length, {
      message: "One offer per variant",
    }),
});
export type NewOffersInput = z.infer<typeof newOffersBody>;
