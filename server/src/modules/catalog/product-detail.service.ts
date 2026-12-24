import { trusted } from "mongoose";

import { NotFoundError } from "../../lib/errors.js";
import { localize, type Locale } from "../../lib/locale.js";
import { Question } from "../questions/question.model.js";
import { requestSummary } from "../reviews/review-summary.service.js";
import { Store } from "../stores/store.model.js";
import { Brand } from "./brand.model.js";
import { Category } from "./category.model.js";
import type { AttributeDef, CategoryFields } from "./category.types.js";
import { DEAL_WINDOW_MS, soldPercent } from "./deal.service.js";
import { availableOf, Offer, withAvailable } from "./offer.model.js";
import { buyBoxOrder, priceAt } from "./product-card.service.js";
import type {
  PublicOffer,
  PublicProductDetail,
  PublicSpec,
} from "./product-detail.types.js";
import { Product } from "./product.model.js";
import { translateMissing } from "./description-translation.service.js";
import type { ProductFields } from "./product.types.js";
import { Variant } from "./variant.model.js";

/** Everything the top of the product page shows. A merged product answers
 * with the slug of the one that took its place (PRD §4.1). */
export async function productDetail(
  idOrSlug: string,
  locale: Locale,
): Promise<PublicProductDetail | { mergedInto: string }> {
  const product =
    (await Product.findOne({ slug: idOrSlug }).lean()) ??
    (/^[0-9a-f]{24}$/i.test(idOrSlug)
      ? await Product.findById(idOrSlug).lean()
      : null);
  if (product?.status === "merged" && product.mergedInto) {
    const into = await Product.findById(product.mergedInto)
      .select("slug")
      .lean();
    if (into) return { mergedInto: into.slug };
  }
  if (product?.status !== "approved") {
    throw new NotFoundError("Product not found");
  }

  const productId = product._id;
  translateMissing(productId, product.description, locale);
  const summary = product.reviewSummary;
  requestSummary(product);
  const [category, brand, allVariants, offers, stores, questionCount] =
    await Promise.all([
      Category.findById(product.categoryId)
        .select("name slug ancestors attributes")
        .lean(),
      product.brandId
        ? Brand.findById(product.brandId).select("name slug").lean()
        : null,
      Variant.find({ productId }).sort({ sku: 1 }).lean(),
      Offer.find({
        productId,
        status: "active",
        ...withAvailable(),
      })
        .sort({ _id: 1 })
        .lean(),
      // A suspended store sells nothing (PRD §2.3).
      Store.find({ status: "active" })
        .select("name slug isPlatform logo rating stats.salesCount returnDays")
        .lean(),
      Question.countDocuments({ productId, status: "approved" }),
    ]);
  const { path, defs } = await withInherited(category);
  // A seller color in review (PRD §4.2) isn't there for buyers yet.
  const inReview = new Set(
    (product.colors ?? []).flatMap((c) =>
      c.status === "pending" ? c.value : [],
    ),
  );
  const variants = allVariants.filter(
    (v) => !inReview.has(v.attrs.color ?? ""),
  );

  const now = new Date();
  const storeOf = new Map(stores.map((s) => [String(s._id), s]));
  const sold = offers
    .filter((o) => storeOf.has(String(o.storeId)))
    .sort(buyBoxOrder(now, storeOf));
  const publicOffer = (o: (typeof sold)[number]): PublicOffer => {
    const store = storeOf.get(String(o.storeId))!;
    const price = priceAt(now, o);
    const onSale = price < o.price;
    return {
      id: o._id.toHexString(),
      price,
      oldPrice: onSale ? o.price : null,
      discountPct: Math.round(((o.price - price) / o.price) * 100),
      saleEndsAt: onSale ? o.saleEndsAt!.toISOString() : null,
      flashDeal:
        onSale && o.saleEndsAt!.getTime() - now.getTime() <= DEAL_WINDOW_MS,
      soldPct: onSale ? soldPercent(o.saleSold ?? 0, availableOf(o)) : null,
      stock: availableOf(o),
      warrantyMonths: o.warranty.months,
      shipsInDays: o.shipsInDays,
      note: o.note ? localize(o.note, locale) : null,
      store: {
        slug: store.slug,
        name: store.name,
        isPlatform: store.isPlatform,
        logo: store.logo ?? null,
        rating: { avg: store.rating.avg, count: store.rating.count },
        salesCount: store.stats.salesCount,
        returnDays: store.returnDays,
      },
    };
  };
  const publicVariants = variants.map((v) => ({
    id: v._id.toHexString(),
    attrs: v.attrs,
    image: v.image ?? null,
    offers: sold.filter((o) => o.variantId.equals(v._id)).map(publicOffer),
  }));
  const ends = publicVariants.flatMap((v) =>
    v.offers.flatMap((o) => o.saleEndsAt ?? []),
  );

  return {
    id: productId.toHexString(),
    slug: product.slug,
    title: localize(product.title, locale),
    titleEn: product.title.en,
    description: localize(product.description, locale),
    images: product.images.map((i) => i.url),
    brand: brand && { slug: brand.slug, name: localize(brand.name, locale) },
    categories: path.map((c) => ({
      slug: c.slug,
      name: localize(c.name, locale),
    })),
    rating: { avg: product.stats.ratingAvg, count: product.stats.ratingCount },
    questionCount,
    reviewSummary: summary
      ? { text: localize(summary.text, locale), count: summary.count }
      : null,
    axes: product.variantAxes.map((key) => {
      const def = defs.get(key);
      const used = new Set(variants.map((v) => v.attrs[key]!));
      const known = (def?.options ?? []).filter((o) => used.delete(o.value));
      return {
        key,
        name: def ? localize(def.name, locale) : key,
        type: def?.type === "color" ? ("color" as const) : ("select" as const),
        options: [
          ...known.map((o) => ({
            value: o.value,
            label: localize(o.label, locale),
            hex: o.hex ?? null,
          })),
          // Seller colors (PRD §4.2), or options taken off the list since.
          ...[...used].map((value) => {
            const own = product.colors.find((c) => c.value === value);
            return own
              ? { value, label: localize(own.label, locale), hex: own.hex }
              : { value, label: value, hex: null };
          }),
        ],
      };
    }),
    variants: publicVariants,
    specGroups: groupSpecs(product.specs, [...defs.values()], locale),
    // ISO times sort as text.
    nextSaleEnd: ends.sort()[0] ?? null,
  };
}

/** A category's path from the top down to itself, and all its attributes. */
export async function withInherited(
  category: Pick<
    CategoryFields,
    "_id" | "name" | "slug" | "ancestors" | "attributes"
  > | null,
) {
  const above = await Category.find({
    _id: trusted({ $in: category?.ancestors ?? [] }),
  })
    .select("name slug attributes")
    .lean();
  const path = [
    ...(category?.ancestors ?? []).flatMap(
      (id) => above.find((c) => c._id.equals(id)) ?? [],
    ),
    ...(category ? [category] : []),
  ];
  // Inherited ones first; the nearest definition wins (PRD §4.1.1).
  const defs = new Map(
    path.flatMap((c) => c.attributes).map((a) => [a.key, a]),
  );
  return { path, defs };
}

/** The filled-in attributes under their groups, in the category's order. */
function groupSpecs(
  specs: ProductFields["specs"],
  defs: AttributeDef[],
  locale: Locale,
): PublicProductDetail["specGroups"] {
  const filled = defs.filter((d) => specs[d.key] !== undefined);
  return [...Map.groupBy(filled, (d) => d.group.en).values()].map((group) => ({
    name: localize(group[0]!.group, locale),
    specs: group.map((def) => publicSpec(def, specs[def.key]!, locale)),
  }));
}

export function publicSpec(
  def: AttributeDef,
  value: ProductFields["specs"][string],
  locale: Locale,
): PublicSpec {
  const base = { key: def.key, name: localize(def.name, locale) };
  if (typeof value === "number") {
    return { ...base, type: "number", value, unit: def.unit ?? null };
  }
  if (typeof value === "boolean") return { ...base, type: "boolean", value };
  return {
    ...base,
    type: "text",
    values: [value].flat().map((v) => {
      const option = def.options?.find((o) => o.value === v);
      return option ? localize(option.label, locale) : v;
    }),
  };
}
