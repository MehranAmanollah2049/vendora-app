// My products (PRD §12.7): the products a store submitted, with their
// review status, and the edit suggestions it sent for live ones (§4.1.2).
import { trusted, type Types } from "mongoose";

import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "../../lib/errors.js";
import { localize, type Locale } from "../../lib/locale.js";
import { startApproval } from "../autoprocess/autoprocess.service.js";
import { Brand } from "../catalog/brand.model.js";
import { Category } from "../catalog/category.model.js";
import { Offer } from "../catalog/offer.model.js";
import { Product } from "../catalog/product.model.js";
import { Suggestion } from "../catalog/suggestion.model.js";
import { Variant } from "../catalog/variant.model.js";
import { headsOf } from "./sell.service.js";
import type { SuggestionInput } from "./seller.schemas.js";
import type {
  EditableSubmission,
  ProductTabCounts,
  SellerSuggestion,
  Submission,
} from "./seller.types.js";

export const PRODUCTS_PER_PAGE = 20;

const submittedBy = (storeId: Types.ObjectId) => ({
  "createdBy.storeId": storeId,
});

/** Both tabs' counts. */
export async function productTabCounts(
  storeId: Types.ObjectId,
): Promise<ProductTabCounts> {
  const [submissions, suggestions] = await Promise.all([
    Product.countDocuments(submittedBy(storeId)),
    Suggestion.countDocuments({ storeId }),
  ]);
  return { submissions, suggestions };
}

/** One page of the store's submissions, newest first. */
export async function listSubmissions(
  storeId: Types.ObjectId,
  page: number,
  locale: Locale,
): Promise<Submission[]> {
  const products = await Product.find(submittedBy(storeId))
    .select(
      "slug title images brandId categoryId stats status rejectReason createdAt",
    )
    .sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * PRODUCTS_PER_PAGE)
    .limit(PRODUCTS_PER_PAGE)
    .lean();
  const [head, offers] = await Promise.all([
    headsOf(products, locale),
    Offer.aggregate<{ _id: Types.ObjectId; n: number }>([
      {
        $match: {
          storeId,
          status: "active",
          productId: trusted({ $in: products.map((p) => p._id) }),
        },
      },
      { $group: { _id: "$productId", n: { $sum: 1 } } },
    ]),
  ]);
  return products.map((p) => {
    const { id, slug, title, image, brand, category } = head(p);
    return {
      id,
      slug,
      title,
      image,
      brand,
      category,
      status: p.status,
      reason: p.status === "rejected" ? (p.rejectReason ?? null) : null,
      offerCount: offers.find((o) => o._id.equals(p._id))?.n ?? 0,
      createdAt: p.createdAt.toISOString(),
    };
  });
}

/** The store's own submission as the wizard edits it, else `404`. Variant
 * attrs name a new seller color by its name, as the wizard sent it. */
export async function editableSubmission(
  storeId: Types.ObjectId,
  id: string,
): Promise<EditableSubmission> {
  const product = await Product.findOne({
    _id: id,
    ...submittedBy(storeId),
  }).lean();
  if (!product) throw new NotFoundError("Product not found");
  const [category, brand, variants, offers] = await Promise.all([
    Category.findById(product.categoryId).select("slug").lean(),
    product.brandId
      ? Brand.findById(product.brandId).select("slug").lean()
      : null,
    Variant.find({ productId: product._id }).sort({ _id: 1 }).lean(),
    Offer.find({ productId: product._id, storeId }).lean(),
  ]);
  const colorName = new Map(product.colors.map((c) => [c.value, c.label.en]));
  // The wizard's input again: the colors' photos apart from the gallery.
  const colorImages: Record<string, string> = {};
  for (const v of variants) {
    const url = v.image == null ? undefined : product.images[v.image]?.url;
    const color = v.attrs.color;
    if (url && color) colorImages[colorName.get(color) ?? color] = url;
  }
  const photos = new Set(Object.values(colorImages));
  const gallery = product.images
    .map((i) => i.url)
    .filter((u) => !photos.has(u));
  return {
    id,
    status: product.status,
    reason:
      product.status === "rejected" ? (product.rejectReason ?? null) : null,
    category: category?.slug ?? "",
    brand: brand?.slug ?? null,
    title: product.title,
    description: product.description,
    images: gallery.length ? gallery : product.images.map((i) => i.url),
    colorImages,
    specs: product.specs,
    colors: product.colors.map((c) => ({ name: c.label.en, hex: c.hex })),
    variants: variants.flatMap((v) => {
      const offer = offers.find((o) => o.variantId.equals(v._id));
      if (!offer) return [];
      const attrs = { ...v.attrs };
      if (attrs.color && colorName.has(attrs.color)) {
        attrs.color = colorName.get(attrs.color)!;
      }
      return [
        {
          attrs,
          price: offer.price,
          stock: offer.stock,
          warrantyMonths: offer.warranty.months,
          shipsInDays: offer.shipsInDays,
        },
      ];
    }),
  };
}

/** One page of the store's edit suggestions, newest first. */
export async function listSuggestions(
  storeId: Types.ObjectId,
  page: number,
  locale: Locale,
): Promise<SellerSuggestion[]> {
  const suggestions = await Suggestion.find({ storeId })
    .sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * PRODUCTS_PER_PAGE)
    .limit(PRODUCTS_PER_PAGE)
    .lean();
  const products = await Product.find({
    _id: trusted({ $in: suggestions.map((s) => s.productId) }),
  })
    .select("slug title images")
    .lean();
  return suggestions.flatMap((s) => {
    const p = products.find((x) => x._id.equals(s.productId));
    if (!p) return [];
    return [
      {
        id: s._id.toHexString(),
        product: {
          id: p._id.toHexString(),
          slug: p.slug,
          title: localize(p.title, locale),
          image: p.images[0]?.url ?? null,
        },
        field: s.field,
        text: s.text,
        status: s.status,
        reason: s.status === "rejected" ? (s.reason ?? null) : null,
        createdAt: s.createdAt.toISOString(),
      },
    ];
  });
}

/**
 * "Suggest an edit" (PRD §4.1.2): a store with an active offer on a live
 * product suggests a new title or description (English), or a note about
 * its photos or specs. One waiting suggestion per field and product.
 */
export async function suggestEdit(
  user: { _id: Types.ObjectId; role: string },
  storeId: Types.ObjectId,
  productId: string,
  { field, text }: SuggestionInput,
): Promise<{ id: string; status: "pending" | "approved" }> {
  const product = await Product.findOne({ _id: productId, status: "approved" })
    .select("title description")
    .lean();
  if (!product) throw new NotFoundError("Product not found");
  if (
    !(await Offer.exists({ productId: product._id, storeId, status: "active" }))
  ) {
    throw new ForbiddenError("Sell this product to suggest an edit");
  }
  if (
    (field === "title" || field === "description") &&
    text === product[field].en.trim()
  ) {
    throw new ValidationError({ text: "Change the text first" });
  }
  if (
    await Suggestion.exists({
      productId: product._id,
      storeId,
      field,
      status: "pending",
    })
  ) {
    throw new ConflictError(
      "CONFLICT",
      "You suggested this already. It is in review.",
    );
  }
  const created = await Suggestion.create({
    productId: product._id,
    storeId,
    userId: user._id,
    field,
    text,
  });
  return {
    id: created._id.toHexString(),
    status: await startApproval("suggestion", created._id, user),
  };
}
