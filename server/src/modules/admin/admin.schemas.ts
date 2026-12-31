import { z } from "zod";

import { STORED_IMAGE_URL } from "../auth/auth.schemas.js";
import { SHIPMENT_STATUSES } from "../orders/shipment.model.js";
import { REQUEST_TYPES } from "../requests/request.model.js";
import { ATTRIBUTE_TYPES } from "../catalog/category.types.js";
import { l10n, newProductBody } from "../seller/seller.schemas.js";
import {
  ADMIN_PRODUCT_TABS,
  MODERATION_TABS,
  MODERATION_TYPES,
  SUGGESTION_TABS,
} from "./admin.types.js";

const page = z
  .string()
  .regex(/^[1-9]\d{0,4}$/, "Must be a page number")
  .default("1")
  .transform(Number);
const q = z.string().trim().max(100).optional();

/** The payment pill an order shows (PRD §12.8). */
export const ORDER_PAYMENTS = [
  "paid",
  "pending",
  "expired",
  "refunded",
] as const;

export const adminOrdersQuery = z.strictObject({
  q,
  status: z.enum(ORDER_PAYMENTS).optional(),
  /** One buyer's orders (the user page, 10J). */
  buyer: z
    .string()
    .regex(/^[0-9a-f]{24}$/i, "Must be an id")
    .optional(),
  page,
});
export type AdminOrdersQuery = z.infer<typeof adminOrdersQuery>;

export const adminShipmentsQuery = z.strictObject({
  q,
  store: z
    .string()
    .regex(/^[0-9a-f]{24}$/i, "Must be an id")
    .optional(),
  status: z.enum(SHIPMENT_STATUSES).optional(),
  page,
});
export type AdminShipmentsQuery = z.infer<typeof adminShipmentsQuery>;

export const orderParams = z.strictObject({
  id: z.string().regex(/^[0-9a-f]{24}$/i, "Must be an id"),
});

export const adminProductsQuery = z.strictObject({
  status: z.enum(ADMIN_PRODUCT_TABS).default("pending"),
  q,
  /** A store's id, or `admin` for admins' own products. */
  store: z
    .string()
    .regex(/^([0-9a-f]{24}|admin)$/i, "Must be a store id")
    .optional(),
  page,
});
export type AdminProductsQuery = z.infer<typeof adminProductsQuery>;

/** Why a submission is rejected: the seller reads it (PRD §12.7). */
export const rejectBody = z.strictObject({
  reason: z
    .string()
    .trim()
    .min(10, "Use at least 10 characters")
    .max(300, "Use at most 300 characters"),
});
export type RejectInput = z.infer<typeof rejectBody>;

export const mergeBody = z.strictObject({
  intoId: z.string().regex(/^[0-9a-f]{24}$/i, "Must be an id"),
});
export type MergeInput = z.infer<typeof mergeBody>;

export const colorParams = z.strictObject({
  id: z.string().regex(/^[0-9a-f]{24}$/i, "Must be an id"),
  value: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Must be a color"),
});

/** `PATCH /admin/products/:id`: the product's own fields (PRD §4.1); the
 * category and the variants stay. */
export const productEditBody = newProductBody.pick({
  brand: true,
  title: true,
  description: true,
  images: true,
  specs: true,
  /** Replaces those colors' photos; the others keep theirs. */
  colorImages: true,
});
export type ProductEditInput = z.infer<typeof productEditBody>;

export const adminSuggestionsQuery = z.strictObject({
  status: z.enum(SUGGESTION_TABS).default("pending"),
  page,
});
export type AdminSuggestionsQuery = z.infer<typeof adminSuggestionsQuery>;

export const moderationParams = z.strictObject({
  type: z.enum(MODERATION_TYPES),
});
export const moderationPostParams = moderationParams.extend({
  id: orderParams.shape.id,
});
export const moderationQuery = z.strictObject({
  status: z.enum(MODERATION_TABS).default("pending"),
  q,
  page,
});
export type ModerationQuery = z.infer<typeof moderationQuery>;

const objectId = orderParams.shape.id;

/** One attribute of the builder (PRD §3.3 AttributeDef). */
export const attributeBody = z
  .strictObject({
    key: z
      .string()
      .regex(
        /^[a-z][a-z0-9_]{0,39}$/,
        "Use a–z, 0–9 and _, starting with a letter",
      ),
    name: l10n(60, 1),
    group: l10n(40, 1),
    type: z.enum(ATTRIBUTE_TYPES),
    unit: z.string().trim().min(1).max(12).optional(),
    min: z.number().finite().optional(),
    max: z.number().finite().optional(),
    options: z
      .array(
        z.strictObject({
          value: z.string().regex(/^[a-z0-9_]{1,40}$/, "Must be a value"),
          label: l10n(40, 1),
          hex: z
            .string()
            .regex(/^#[0-9A-F]{6}$/i, "Use #RRGGBB")
            .optional(),
        }),
      )
      .max(100)
      .optional(),
    isRequired: z.boolean().default(false),
    isFilterable: z.boolean().default(false),
    isVariant: z.boolean().default(false),
    isIdentity: z.boolean().default(false),
    better: z.enum(["higher", "lower"]).nullable().default(null),
  })
  .superRefine((a, ctx) => {
    const issue = (path: string, message: string) =>
      ctx.addIssue({ code: "custom", path: [path], message });
    const listed = ["select", "multiselect", "color"].includes(a.type);
    if (listed && !a.options?.length) issue("options", "Add at least one");
    if (!listed && a.options) issue("options", "Only for lists");
    const values = a.options?.map((o) => o.value) ?? [];
    if (new Set(values).size !== values.length) {
      issue("options", "Each option once");
    }
    if (a.type === "color" && a.options?.some((o) => !o.hex)) {
      issue("options", "Every color needs its hex");
    }
    if (
      a.type !== "number" &&
      (a.unit || a.min !== undefined || a.max !== undefined)
    ) {
      issue("unit", "Only for numbers");
    }
    if (a.min !== undefined && a.max !== undefined && a.min > a.max) {
      issue("max", "Must be at least the minimum");
    }
    if (a.isVariant && a.type !== "select" && a.type !== "color") {
      issue("isVariant", "Only a select or a color");
    }
    if (a.better && a.type !== "number" && a.type !== "select") {
      issue("better", "Only for numbers and selects");
    }
  });
export type AttributeInput = z.infer<typeof attributeBody>;

/** A picture's address: web links only, never `javascript:` or `data:`. */
const webUrl = z.url({ protocol: /^https?$/ }).max(500);

const categoryFields = {
  name: l10n(60, 2),
  shortName: l10n(24, 1).nullable().optional(),
  slug: z
    .string()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use a–z, 0–9 and dashes")
    .max(60)
    .optional(),
  icon: z
    .string()
    .regex(/^[A-Za-z0-9]{1,60}$/)
    .nullable()
    .optional(),
  image: webUrl.nullable().optional(),
  isActive: z.boolean().optional(),
};
export const categoryBody = z.strictObject({
  ...categoryFields,
  parentId: objectId.nullable().optional(),
});
export type CategoryInput = z.infer<typeof categoryBody>;
export const categoryPatch = z
  .strictObject({
    ...categoryFields,
    name: categoryFields.name.optional(),
    attributes: z.array(attributeBody).max(60).optional(),
  })
  .refine((b) => Object.keys(b).length > 0, "Change something");
export type CategoryPatch = z.infer<typeof categoryPatch>;
export const reorderBody = z.strictObject({
  ids: z.array(objectId).min(1).max(200),
});

// Catalog → Brands (10G, PRD §3.4).
const brandFields = {
  name: l10n(60, 1),
  slug: z
    .string()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use a–z, 0–9 and dashes")
    .max(60)
    .optional(),
  logo: webUrl.nullable().optional(),
  description: l10n(1000, 1).nullable().optional(),
  isActive: z.boolean().optional(),
};
export const brandBody = z.strictObject(brandFields);
export type BrandInput = z.infer<typeof brandBody>;
export const brandPatch = z
  .strictObject({
    ...brandFields,
    name: brandFields.name.optional(),
    /** Its place on the home row (1–16, clamped to the end); `null` takes
     * it off. */
    featuredOrder: z.number().int().min(1).max(16).nullable().optional(),
  })
  .refine((b) => Object.keys(b).length > 0, "Change something");
export type BrandPatch = z.infer<typeof brandPatch>;
export const adminBrandsQuery = z.strictObject({ q, page });
export type AdminBrandsQuery = z.infer<typeof adminBrandsQuery>;

// Requests (10I, PRD §4.23).
export const adminRequestsQuery = z.strictObject({
  type: z.enum(REQUEST_TYPES).default("seller"),
  status: z.enum(["pending", "decided"]).default("pending"),
  page,
});
export type AdminRequestsQuery = z.infer<typeof adminRequestsQuery>;

// Users (10J, PRD §2.1).
export const adminUsersQuery = z.strictObject({
  q,
  role: z.enum(["user", "seller", "admin"]).optional(),
  status: z.enum(["active", "deactivated"]).optional(),
  page,
});
export type AdminUsersQuery = z.infer<typeof adminUsersQuery>;
export const userPatch = z
  .strictObject({
    role: z.enum(["user", "admin"]).optional(),
    status: z.enum(["active", "deactivated"]).optional(),
  })
  .refine((b) => Object.keys(b).length > 0, "Change something");
export type UserPatch = z.infer<typeof userPatch>;

// Stores (10K, PRD §2.3).
export const adminStoresQuery = z.strictObject({
  status: z.enum(["active", "suspended"]).optional(),
  page,
});
export type AdminStoresQuery = z.infer<typeof adminStoresQuery>;
/** The reason is what the owner and other admins read. */
export const storePatch = z.discriminatedUnion("status", [
  z.strictObject({
    status: z.literal("suspended"),
    reason: z.string().trim().min(3).max(500),
  }),
  z.strictObject({ status: z.literal("active") }),
]);
export type StorePatch = { status: "active" | "suspended"; reason?: string };

// Finance (10M, PRD §4.25).
export const financeSummaryQuery = z.strictObject({
  days: z.enum(["7", "30"]).default("30").transform(Number) as z.ZodType<
    7 | 30
  >,
});
export const financeLedgerQuery = z.strictObject({
  account: z.enum(["wallet", "store", "platform"]).optional(),
  page,
});
export type FinanceLedgerQuery = z.infer<typeof financeLedgerQuery>;
export const withdrawalsQuery = z.strictObject({
  status: z.enum(["pending", "approved", "rejected"]).optional(),
  page,
});
export type WithdrawalsQuery = z.infer<typeof withdrawalsQuery>;
export const adjustmentBody = z.strictObject({
  owner: z.string().regex(/^(user|store):[0-9a-f]{24}$/i, "Pick an account"),
  /** Cents: above 0 adds money, below takes it. */
  amount: z
    .number()
    .int()
    .refine((n) => n !== 0, "Enter an amount above $0")
    .refine((n) => Math.abs(n) <= 10_000_000, "At most $100,000"),
  note: z
    .string()
    .trim()
    .min(5, "A note is required")
    .max(200, "Use at most 200 characters"),
});
export type AdjustmentInput = z.infer<typeof adjustmentBody>;

// Home content (10N).
const bannerFields = {
  placement: z.enum(["home", "search"]),
  /** A stored upload per language; English is required. */
  image: z.strictObject({
    en: z.string().regex(STORED_IMAGE_URL, "Upload the image first"),
    ...Object.fromEntries(
      (["fa", "ar", "ckb"] as const).map((l) => [
        l,
        z.string().regex(STORED_IMAGE_URL, "Upload the image first").optional(),
      ]),
    ),
  }) as z.ZodType<{ en: string; fa?: string; ar?: string; ckb?: string }>,
  /** A page of this site: `/deals`, never another domain. */
  link: z
    .string()
    .trim()
    .max(300)
    .regex(/^\/(?!\/)\S*$/, "Use a path on Vendora, like /deals"),
  title: l10n(80, 1).nullable().optional(),
  isActive: z.boolean().optional(),
};
export const bannerBody = z.strictObject(bannerFields);
export type BannerInput = z.infer<typeof bannerBody>;
export const bannerPatch = z
  .strictObject({
    ...bannerFields,
    placement: bannerFields.placement.optional(),
    image: bannerFields.image.optional(),
    link: bannerFields.link.optional(),
  })
  .refine((b) => Object.keys(b).length > 0, "Change something");
export type BannerPatch = z.infer<typeof bannerPatch>;

// Settings (10O, PRD §3.22).
const cents = z.number().int().min(0).max(10_000_000);
export const settingsPatch = z
  .strictObject({
    autoProcess: z
      .strictObject({
        enabled: z.boolean(),
        intervalSec: z.number().int().min(5).max(3600),
      })
      .partial(),
    commissionRate: z.number().min(0).max(0.5),
    shippingFee: cents,
    freeShippingOver: cents.nullable(),
    paymentTimeoutMin: z.number().int().min(5).max(120),
    // The tick runs every 12 hours, so finer steps would never be kept.
    storyEveryHours: z.number().int().min(12).max(168).multipleOf(12),
  })
  .partial()
  .refine((b) => Object.keys(b).length > 0, "Change something");
/** The words the admin types to reset the demo (PRD §7.3). */
export const RESET_PHRASE = "RESET";
export const demoResetBody = z.strictObject({
  confirm: z.literal(RESET_PHRASE, { error: `Type ${RESET_PHRASE}` }),
});

// Audit log (10P).
export const auditQuery = z.strictObject({
  /** `people`: admins; `auto`: auto-process. */
  actor: z.enum(["people", "auto"]).optional(),
  q,
  page,
});
export type AuditQuery = z.infer<typeof auditQuery>;
