import { z } from "zod";

import { STORED_IMAGE_URL } from "../auth/auth.schemas.js";
import { SUGGESTION_FIELDS } from "../catalog/suggestion.model.js";
import { sellerPayload } from "../requests/request.schemas.js";
import { RETURN_DAYS } from "../stores/store.model.js";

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

const attrs = z.record(
  z.string().regex(/^[a-z][a-z0-9_]*$/),
  z.string().max(60),
);
/** A seller color (PRD §4.2). */
const newColor = z.strictObject({
  name: z
    .string()
    .trim()
    .min(2, "Use 2–24 characters")
    .max(24, "Use 2–24 characters")
    .regex(/[a-z]/i, "Use Latin letters"),
  hex: z.string().regex(/^#[0-9A-F]{6}$/i, "Use a code like #2E6B4F"),
});

const storedImage = z
  .string()
  .regex(STORED_IMAGE_URL, "Upload the photo first");
/** A photo per color, by the color as a variant's `attrs.color` names it
 * (PRD §4.1.1): color is the one axis that changes the look. */
export const colorImages = z
  .record(z.string().max(60), storedImage)
  .refine((c) => Object.keys(c).length <= 20, "Use up to 20 colors")
  .default({});

export const addVariantBody = z.strictObject({
  /** One option value per axis; without the color axis when `color` is set. */
  attrs,
  color: newColor.optional(),
  /** The color's photo; needed when no variant has its color yet. */
  image: storedImage.optional(),
});
export type AddVariantInput = z.infer<typeof addVariantBody>;

/** Cents. */
const MAX_PRICE = 100_000_00;

const offerFields = {
  price: z.number().int().min(1).max(MAX_PRICE),
  salePrice: z.number().int().min(1).optional(),
  saleEndsAt: z.coerce.date().optional(),
  stock: z.number().int().min(0).max(100_000),
  warrantyMonths: z.number().int().min(0).max(60),
  shipsInDays: z.number().int().min(0).max(30),
  note: z.string().trim().max(200).optional(),
};
type OfferFields = z.infer<z.ZodObject<typeof offerFields>>;
const saleRules = <T extends z.ZodType<OfferFields>>(schema: T) =>
  schema
    .refine((o) => o.salePrice === undefined || o.salePrice < o.price, {
      path: ["salePrice"],
      message: "Lower than the price",
    })
    .refine((o) => o.saleEndsAt === undefined || o.salePrice !== undefined, {
      path: ["saleEndsAt"],
      message: "Only with a sale price",
    });

const newOffer = saleRules(
  z.strictObject({ variantId: objectId, ...offerFields }),
);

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

export const OFFER_TABS = ["all", "active", "paused", "low", "out"] as const;
export type OfferTab = (typeof OFFER_TABS)[number];

const page = z
  .string()
  .regex(/^[1-9]\d{0,4}$/, "Must be a page number")
  .default("1")
  .transform(Number);

export const offersQuery = z.strictObject({
  tab: z.enum(OFFER_TABS).default("all"),
  q: z.string().trim().max(100).optional(),
  page,
});
export type OffersQuery = z.infer<typeof offersQuery>;

export const offerParams = z.strictObject({ id: objectId });

/** `PATCH /seller/offers/:id`: only the fields sent change. */
export const offerPatchBody = z
  .strictObject({
    price: offerFields.price.optional(),
    /** `null` ends the sale. */
    salePrice: offerFields.salePrice.nullable(),
    saleEndsAt: offerFields.saleEndsAt,
    stock: offerFields.stock.optional(),
    /** The row's − / + stepper. */
    stockBy: z.union([z.literal(1), z.literal(-1)]).optional(),
    warrantyMonths: offerFields.warrantyMonths.optional(),
    shipsInDays: offerFields.shipsInDays.optional(),
    note: z.string().trim().max(200).nullable().optional(),
    status: z.enum(["active", "paused"]).optional(),
  })
  .refine((o) => !(o.stock !== undefined && o.stockBy !== undefined), {
    path: ["stockBy"],
    message: "Send stock or stockBy",
  })
  .refine(
    (o) => o.saleEndsAt === undefined || typeof o.salePrice === "number",
    {
      path: ["saleEndsAt"],
      message: "Only with a sale price",
    },
  );
export type OfferPatch = z.infer<typeof offerPatchBody>;

export const bulkOffersBody = z.strictObject({
  ids: z.array(objectId).min(1).max(100),
  action: z.enum(["pause", "resume", "delete"]),
});
export type BulkOffersInput = z.infer<typeof bulkOffersBody>;

export const restoreOffersBody = z.strictObject({
  ids: z.array(objectId).min(1).max(100),
});
export type RestoreOffersInput = z.infer<typeof restoreOffersBody>;

const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Must be a slug");

export const categoryParams = z.strictObject({ slug });

/** `L10n` with English required; empty translations are left out. */
export const l10n = (max: number, min: number) =>
  z.strictObject({
    en: z
      .string()
      .trim()
      .min(min, `Use at least ${min} characters`)
      .max(max, `Use at most ${max} characters`),
    ...Object.fromEntries(
      (["fa", "ar", "ckb"] as const).map((l) => [
        l,
        z.string().trim().max(max).optional(),
      ]),
    ),
  }) as z.ZodType<{ en: string; fa?: string; ar?: string; ckb?: string }>;

const specValue = z.union([
  z.string().trim().min(1).max(200),
  z.number().finite(),
  z.boolean(),
  z.array(z.string().max(60)).min(1).max(30),
]);

export const newProductQuery = z.strictObject({
  dryRun: z.enum(["0", "1"]).optional(),
});

/** `POST /seller/products` (PRD §4.1): a new product, its variants and the
 * store's offer on each. */
export const newProductBody = z.strictObject({
  /** A leaf. */
  category: slug,
  brand: slug,
  title: l10n(120, 3),
  description: l10n(2000, 20),
  images: z
    .array(storedImage)
    .min(1, "Add at least one photo")
    // 10 in the gallery, a product being edited also has its colors'.
    .max(30, "Use up to 30 photos")
    .refine((all) => new Set(all).size === all.length, "A photo is twice"),
  specs: z.record(z.string().regex(/^[a-z][a-z0-9_]*$/), specValue),
  /** New seller colors; a variant's `attrs.color` names one by its name. */
  colors: z.array(newColor).max(20).default([]),
  /** Needed for every color the variants use. */
  colorImages,
  variants: z
    .array(saleRules(z.strictObject({ attrs, ...offerFields })))
    .min(1, "Add at least one variant")
    .max(50),
  /** The seller saw the possible duplicates and says it's another product. */
  different: z.boolean().default(false),
});
export type NewProductInput = z.infer<typeof newProductBody>;

export const translateBody = z.strictObject({
  fields: z
    .record(
      z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]*$/),
      z.string().trim().min(1).max(2000),
    )
    .refine((f) => {
      const n = Object.keys(f).length;
      return n >= 1 && n <= 20;
    }, "Send 1 to 20 fields"),
});
export type TranslateInput = z.infer<typeof translateBody>;

/** `GET /seller/products`, `GET /seller/suggestions`. */
export const pageQuery = z.strictObject({ page });
export type PageQuery = z.infer<typeof pageQuery>;

/** Characters a suggestion's text takes, by field (PRD §4.1.2): a new title
 * or description as the wizard allows it, else a note. */
const SUGGESTION_LENGTH = {
  title: [3, 120],
  description: [20, 2000],
  images: [10, 1000],
  specs: [10, 1000],
} as const;

export const suggestionBody = z
  .strictObject({
    field: z.enum(SUGGESTION_FIELDS),
    text: z.string().trim().max(2000),
  })
  .superRefine(({ field, text }, ctx) => {
    const [min, max] = SUGGESTION_LENGTH[field];
    if (text.length < min || text.length > max) {
      ctx.addIssue({
        code: "custom",
        path: ["text"],
        message: `Use ${min}–${max} characters`,
      });
    }
  });
export type SuggestionInput = z.infer<typeof suggestionBody>;

export const SHIPMENT_TABS = ["active", "delivered", "cancelled"] as const;
export type ShipmentTab = (typeof SHIPMENT_TABS)[number];

export const shipmentsQuery = z.strictObject({
  tab: z.enum(SHIPMENT_TABS).default("active"),
  /** Part of an order number; anything else typed is dropped. */
  q: z
    .string()
    .max(40)
    .transform((q) => q.replace(/[^0-9a-z-]/gi, ""))
    .optional(),
  page,
});
export type ShipmentsQuery = z.infer<typeof shipmentsQuery>;

export const shipmentParams = z.strictObject({ id: objectId });

/** PRD §4.13.1: 6–30 letters, digits, spaces or dashes, kept upper case. */
export const trackingNumber = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9 -]{6,30}$/, "Use 6–30 letters, digits, spaces or dashes")
  .transform((n) => n.toUpperCase());

export const shipmentStatusBody = z.strictObject({
  status: z.enum(["checking", "sending", "delivered"]),
  trackingNumber: trackingNumber.optional(),
});
export type ShipmentStatusBody = z.infer<typeof shipmentStatusBody>;

export const trackingBody = z.strictObject({ trackingNumber });
export type TrackingBody = z.infer<typeof trackingBody>;

/** Why the store cancels a shipment: the choices of its dialog. */
export const SELLER_CANCEL_REASONS = [
  "out_of_stock",
  "damaged",
  "buyer_asked",
] as const;
export const sellerCancelBody = z.strictObject({
  reason: z.enum(SELLER_CANCEL_REASONS),
});
export type SellerCancelBody = z.infer<typeof sellerCancelBody>;

/** Earnings → Ledger tabs (PRD §12.7). */
export const LEDGER_BUCKETS = ["all", "available", "pending"] as const;

export const ledgerQuery = z.strictObject({
  bucket: z.enum(LEDGER_BUCKETS).default("all"),
  page,
});
export type LedgerQuery = z.infer<typeof ledgerQuery>;

/** $10 at least (PRD §4.24), in cents. */
export const MIN_WITHDRAWAL = 1000;

export const withdrawalBody = z.strictObject({
  amount: z.number().int().min(MIN_WITHDRAWAL),
  holderName: z.string().trim().min(3).max(80),
  // Fake, format-checked only: kept without spaces, upper case.
  iban: z
    .string()
    .transform((s) => s.replace(/\s+/g, "").toUpperCase())
    .pipe(z.string().regex(/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/, "Check the IBAN")),
});
export type WithdrawalInput = z.infer<typeof withdrawalBody>;

/** A store's discount code (PRD §3.15, §4.14). Rules across fields (percent
 * range, dates) are checked against the whole code in the service. */
const codeFields = {
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{4,20}$/, "Use 4–20 letters, numbers or dashes"),
  type: z.enum(["percent", "fixed"]),
  /** Percent, or cents. */
  value: z.number().int().min(1).max(MAX_PRICE),
  maxDiscount: z.number().int().min(1).max(MAX_PRICE).nullable(),
  minSubtotal: z.number().int().min(0).max(MAX_PRICE),
  startsAt: z.coerce.date(),
  /** `null`: it never ends. */
  endsAt: z.coerce.date().nullable(),
  totalLimit: z.number().int().min(1).max(1_000_000).nullable(),
  perUserLimit: z.number().int().min(1).max(100),
  scope: z.strictObject({
    categoryIds: z.array(objectId).max(50),
    brandIds: z.array(objectId).max(50),
  }),
  isActive: z.boolean(),
  /** Sends it to past buyers (§4.14.1), once. */
  announce: z.literal(true),
};

export const newCodeBody = z.strictObject({
  ...codeFields,
  maxDiscount: codeFields.maxDiscount.default(null),
  endsAt: codeFields.endsAt.default(null),
  minSubtotal: codeFields.minSubtotal.default(0),
  totalLimit: codeFields.totalLimit.default(null),
  perUserLimit: codeFields.perUserLimit.default(1),
  scope: codeFields.scope.default({ categoryIds: [], brandIds: [] }),
  isActive: codeFields.isActive.default(true),
  announce: codeFields.announce.optional(),
});
export type NewCodeInput = z.infer<typeof newCodeBody>;

export const codePatchBody = z.strictObject(codeFields).partial();
export type CodePatch = z.infer<typeof codePatchBody>;

export const codeParams = z.strictObject({ id: objectId });

export const codeScopeQuery = z.strictObject({
  kind: z.enum(["category", "brand"]),
  q: z.string().trim().max(100).default(""),
});
export type CodeScopeQuery = z.infer<typeof codeScopeQuery>;

/** Words to look for in a post; matched literally. */
const postSearch = z.string().trim().max(100).optional();

export const sellerReviewsQuery = z.strictObject({
  product: objectId.optional(),
  /** `5`: five stars; `low`: one to four. */
  stars: z.enum(["5", "low"]).optional(),
  q: postSearch,
  page,
});
export type SellerReviewsQuery = z.infer<typeof sellerReviewsQuery>;

export const sellerQuestionsQuery = z.strictObject({
  product: objectId.optional(),
  /** By whether the store has answered (an answer not rejected). */
  filter: z.enum(["unanswered", "answered", "all"]).default("unanswered"),
  q: postSearch,
  page,
});
export type SellerQuestionsQuery = z.infer<typeof sellerQuestionsQuery>;

export const REPORT_REASONS = ["rude", "spam", "offTopic", "other"] as const;

export const reportBody = z
  .strictObject({
    targetType: z.enum(["review", "question", "answer"]),
    targetId: objectId,
    reason: z.enum(REPORT_REASONS),
    note: z.string().trim().max(500).optional(),
  })
  .refine((r) => r.reason !== "other" || !!r.note, {
    path: ["note"],
    message: "Say what is wrong",
  });
export type ReportInput = z.infer<typeof reportBody>;

/** `PATCH /seller/store` (PRD §7.3): any of the store page's own fields; the
 * slug never changes. `logo` is a URL `POST /uploads/images?kind=logo`
 * answered, or `null` to remove it. */
export const storePatchBody = z
  .strictObject({
    name: sellerPayload.shape.storeName,
    logo: z
      .string()
      .regex(STORED_IMAGE_URL, "Upload the logo first")
      .nullable(),
    description: l10n(1000, 20),
    businessType: sellerPayload.shape.businessType,
    returnDays: z.union(RETURN_DAYS.map((d) => z.literal(d))),
    contact: sellerPayload.shape.contact,
    address: sellerPayload.shape.address,
  })
  .partial()
  .refine((body) => Object.keys(body).length > 0, "Nothing to change");
export type StorePatch = z.infer<typeof storePatchBody>;
