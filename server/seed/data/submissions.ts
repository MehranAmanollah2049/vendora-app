// My products (task 9E): TechHub's own submissions (one in review, one
// rejected) and its edit suggestions, so the page has every state.
import type { Types } from "mongoose";

import type { SeedContext } from "../context.js";
import { DAY, oid } from "../ids.js";
import type { OfferDoc } from "./offers.js";
import type { ProductDoc, VariantDoc } from "./products.js";

const STORE = "techhub";
const OWNER = "user:mehranamanollah3040@gmail.com";

export type SuggestionDoc = {
  _id: Types.ObjectId;
  productId: Types.ObjectId;
  storeId: Types.ObjectId;
  userId: Types.ObjectId;
  field: "title" | "description" | "images" | "specs";
  text: string;
  status: "pending" | "approved" | "rejected";
  decidedBy?: Types.ObjectId;
  reason?: string;
  createdAt: Date;
  updatedAt: Date;
};

export function buildSubmissions(
  ctx: SeedContext,
  products: ProductDoc[],
  variants: VariantDoc[],
  offers: OfferDoc[],
) {
  const now = ctx.now.getTime();
  const at = (days: number) => new Date(now - days * DAY);
  const storeId = oid(`store:${STORE}`);
  const userId = oid(OWNER);
  // Products TechHub sells, in a fixed order.
  const sold = products.filter((p) =>
    offers.some(
      (o) =>
        o.storeId.equals(storeId) &&
        o.productId.equals(p._id) &&
        o.status === "active",
    ),
  );
  const [first, second, third] = sold;

  // Copies of a live product: the rejected one is a duplicate of it.
  const submissions = [
    { from: first!, suffix: "Lite", days: 1, rejected: undefined },
    {
      from: second!,
      suffix: "2026 Edition",
      days: 6,
      rejected:
        "It is already in the catalog. Sell it from the existing product.",
    },
  ].map(({ from, suffix, days, rejected }) => {
    const _id = oid(`submission:${from.slug}`);
    const title = `${from.title.en} ${suffix}`;
    const variant = variants.find((v) => v.productId.equals(from._id))!;
    const variantId = oid(`submission-variant:${from.slug}`);
    return {
      product: {
        ...from,
        _id,
        title: { en: title },
        slug: `${from.slug}-${suffix.toLowerCase().replace(/\s+/g, "-")}`,
        // Only its one variant's color photo (one photo per color).
        images: [from.images[variant.image]!],
        description: { en: from.description.en },
        status: rejected ? "rejected" : "pending",
        ...(rejected && { rejectReason: rejected }),
        createdBy: { userId, storeId },
        stats: {
          ...from.stats,
          salesCount: 0,
          sales30d: 0,
          viewCount: 0,
          ratingAvg: 0,
          ratingCount: 0,
          minPrice: null,
          maxDiscountPct: 0,
          inStock: false,
          sellerCount: 0,
        },
        createdAt: at(days),
        updatedAt: at(days),
      },
      variant: {
        ...variant,
        _id: variantId,
        productId: _id,
        sku: `VD-${_id.toHexString().slice(-6).toUpperCase()}-01`,
        image: 0,
        createdAt: at(days),
        updatedAt: at(days),
      },
      offer: {
        _id: oid(`submission-offer:${from.slug}`),
        storeId,
        productId: _id,
        variantId,
        price: 19_900,
        stock: 12,
        reserved: 0,
        warranty: { months: 12 },
        shipsInDays: 2,
        status: "pending",
        createdAt: at(days),
        updatedAt: at(days),
      },
    };
  });

  const suggestion = (
    p: ProductDoc,
    n: number,
    fields: Pick<SuggestionDoc, "field" | "text" | "status" | "reason">,
    days: number,
  ): SuggestionDoc => ({
    _id: oid(`suggestion:${p.slug}:${n}`),
    productId: p._id,
    storeId,
    userId,
    ...fields,
    ...(fields.status !== "pending" && { decidedBy: oid("user:admin") }),
    createdAt: at(days),
    updatedAt: at(fields.status === "pending" ? days : days - 1),
  });
  const suggestions = [
    suggestion(
      first!,
      1,
      {
        field: "specs",
        text: "The box also has a USB-C cable and a quick start guide.",
        status: "pending",
      },
      2,
    ),
    suggestion(
      first!,
      4,
      {
        field: "title",
        text: `${first!.title.en} with charging case`,
        status: "pending",
      },
      1,
    ),
    suggestion(
      second!,
      2,
      {
        field: "images",
        text: "Add a photo of the back, so buyers can see the ports.",
        status: "approved",
      },
      9,
    ),
    suggestion(
      third!,
      3,
      {
        field: "title",
        text: `${third!.title.en} (Latest model)`,
        status: "rejected",
        reason: "Titles don't say how new a product is.",
      },
      14,
    ),
  ];

  return {
    submittedProducts: submissions.map((s) => s.product),
    submittedVariants: submissions.map((s) => s.variant),
    submittedOffers: submissions.map((s) => s.offer),
    suggestions,
  };
}
