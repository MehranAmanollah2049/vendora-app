import { trusted, type Types } from "mongoose";

import { localize, type L10n, type Locale } from "../../lib/locale.js";
import { Brand } from "./brand.model.js";
import { Category } from "./category.model.js";
import type { CardOffer, PublicProductCard } from "./product-card.types.js";

const MAX_DOTS = 4;

type ProductRow = {
  _id: Types.ObjectId;
  title: L10n;
  slug: string;
  categoryId: Types.ObjectId;
  brandId?: Types.ObjectId | null;
  images: { url: string }[];
  stats: { ratingAvg: number; ratingCount: number };
};

/** One card per offer, in the given order. Products that aren't approved are
 * left out.
 * shortcut: raw collections, until products and offers have models (4A). */
export async function productCards(
  offers: CardOffer[],
  locale: Locale,
): Promise<PublicProductCard[]> {
  const db = Category.db;
  const ids = offers.map((o) => o.productId);
  const [products, inStock] = await Promise.all([
    db
      .collection<ProductRow>("products")
      .find({ _id: { $in: ids }, status: "approved" })
      .project<ProductRow>({
        title: 1,
        slug: 1,
        categoryId: 1,
        brandId: 1,
        images: { $slice: 1 },
        stats: 1,
      })
      .toArray(),
    db.collection("offers").distinct("variantId", {
      productId: { $in: ids },
      status: "active",
      stock: { $gt: 0 },
    }),
  ]);

  const [brands, categories, variants] = await Promise.all([
    // `sanitizeFilter` is on: operators the server writes itself are trusted.
    Brand.find({
      _id: trusted({ $in: products.flatMap((p) => p.brandId ?? []) }),
    })
      .select("name slug")
      .lean(),
    Category.find({ _id: trusted({ $in: products.map((p) => p.categoryId) }) })
      .select("ancestors")
      .lean(),
    db
      .collection<{
        productId: Types.ObjectId;
        attrs: Record<string, string>;
      }>("variants")
      .find({ _id: { $in: inStock } })
      .toArray(),
  ]);
  // A category inherits its ancestors' attributes (PRD §4.1.1).
  const palettes = await Category.find({
    _id: trusted({ $in: categories.flatMap((c) => [c._id, ...c.ancestors]) }),
    "attributes.key": "color",
  })
    .select("attributes")
    .lean();

  const colorsOf = (p: ProductRow) => {
    const sold = new Set(
      variants
        .filter((v) => v.productId.equals(p._id))
        .map((v) => v.attrs.color),
    );
    const category = categories.find((c) => c._id.equals(p.categoryId));
    const lineage = category
      ? [category._id, ...[...category.ancestors].reverse()]
      : [];
    // The nearest definition wins.
    const palette = lineage
      .map((id) => palettes.find((c) => c._id.equals(id)))
      .find(Boolean);
    const options = (
      palette?.attributes.find((a) => a.key === "color")?.options ?? []
    ).flatMap((o) =>
      o.hex && sold.has(o.value)
        ? [{ label: localize(o.label, locale), hex: o.hex }]
        : [],
    );
    return {
      options: options.slice(0, MAX_DOTS),
      more: Math.max(0, options.length - MAX_DOTS),
    };
  };

  return offers.flatMap((offer) => {
    const p = products.find((x) => x._id.equals(offer.productId));
    if (!p) return [];
    const brand = brands.find((b) => p.brandId && b._id.equals(p.brandId));
    return [
      {
        id: p._id.toHexString(),
        slug: p.slug,
        title: localize(p.title, locale),
        image: p.images[0]?.url ?? null,
        brand: brand
          ? { slug: brand.slug, name: localize(brand.name, locale) }
          : null,
        rating: { avg: p.stats.ratingAvg, count: p.stats.ratingCount },
        colors: colorsOf(p),
        price: offer.price,
        oldPrice: offer.oldPrice,
        discountPct: offer.discountPct,
        stock: offer.stock,
      },
    ];
  });
}
