import { trusted, type Types } from "mongoose";

import { localize, type Locale } from "../../lib/locale.js";
import { Store, type StoreFields } from "../stores/store.model.js";
import { Brand } from "./brand.model.js";
import { Category } from "./category.model.js";
import {
  availableOf,
  Offer,
  withAvailable,
  type OfferFields,
} from "./offer.model.js";
import type { CardOffer, PublicProductCard } from "./product-card.types.js";
import { Product } from "./product.model.js";
import { Variant } from "./variant.model.js";

const MAX_DOTS = 4;

type PricedOffer = Pick<
  OfferFields,
  "storeId" | "price" | "salePrice" | "saleStartsAt" | "saleEndsAt"
>;

/** What an offer costs at `now`. */
export const priceAt = (now: Date, o: Omit<PricedOffer, "storeId">): number =>
  o.salePrice && o.saleStartsAt! <= now && now < o.saleEndsAt!
    ? o.salePrice
    : o.price;

/** Buy-box order (PRD §4.3): the lowest price now, then the better rated
 * store, then Vendora. */
export const buyBoxOrder =
  (
    now: Date,
    storeOf: Map<string, Pick<StoreFields, "isPlatform" | "rating">>,
  ) =>
  (a: PricedOffer, b: PricedOffer) => {
    const [x, y] = [a, b].map((o) => storeOf.get(String(o.storeId)));
    return (
      priceAt(now, a) - priceAt(now, b) ||
      (y?.rating.avg ?? 0) - (x?.rating.avg ?? 0) ||
      Number(y?.isPlatform ?? false) - Number(x?.isPlatform ?? false)
    );
  };

/** The buy-box offer of each product, in the given order. On a store's page,
 * its own cheapest. */
export async function cardOffers(
  productIds: Types.ObjectId[],
  storeId?: Types.ObjectId,
): Promise<CardOffer[]> {
  const now = new Date();
  const [offers, stores] = await Promise.all([
    Offer.find({
      productId: trusted({ $in: productIds }),
      ...(storeId && { storeId }),
      status: "active",
      ...withAvailable(),
    })
      .select(
        "productId storeId price salePrice saleStartsAt saleEndsAt stock reserved",
      )
      .sort({ _id: 1 })
      .lean(),
    Store.find().select("isPlatform rating").lean(),
  ]);
  const better = buyBoxOrder(
    now,
    new Map(stores.map((s) => [String(s._id), s])),
  );
  const byProduct = Map.groupBy(offers, (o) => String(o.productId));
  return productIds.map((productId) => {
    const best = byProduct.get(String(productId))?.sort(better)[0];
    if (!best) {
      return { productId, price: 0, oldPrice: null, discountPct: 0, stock: 0 };
    }
    const price = priceAt(now, best);
    const onSale = price < best.price;
    return {
      productId,
      offerId: best._id,
      price,
      oldPrice: onSale ? best.price : null,
      discountPct: Math.round(((best.price - price) / best.price) * 100),
      stock: availableOf(best),
    };
  });
}

/** One card per offer, in the given order. Products that aren't approved are
 * left out. With `storeId`, the colors are those that store has. */
export async function productCards(
  offers: CardOffer[],
  locale: Locale,
  storeId?: Types.ObjectId,
): Promise<PublicProductCard[]> {
  const ids = offers.map((o) => o.productId);
  const [products, inStock] = await Promise.all([
    Product.find({ _id: trusted({ $in: ids }), status: "approved" })
      .select({
        title: 1,
        slug: 1,
        categoryId: 1,
        brandId: 1,
        images: { $slice: 1 },
        stats: 1,
      })
      .lean(),
    Offer.distinct("variantId", {
      productId: trusted({ $in: ids }),
      ...(storeId && { storeId }),
      status: "active",
      ...withAvailable(),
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
      .select("name slug ancestors")
      .lean(),
    Variant.find({ _id: trusted({ $in: inStock }) })
      .select("productId attrs")
      .lean(),
  ]);
  // A category inherits its ancestors' attributes (PRD §4.1.1).
  const palettes = await Category.find({
    _id: trusted({ $in: categories.flatMap((c) => [c._id, ...c.ancestors]) }),
    "attributes.key": "color",
  })
    .select("attributes")
    .lean();

  const categoryOf = (p: (typeof products)[number]) =>
    categories.find((c) => c._id.equals(p.categoryId))!;
  const colorsOf = (p: (typeof products)[number]) => {
    const sold = new Set(
      variants
        .filter((v) => v.productId.equals(p._id))
        .map((v) => v.attrs.color),
    );
    const { _id, ancestors } = categoryOf(p);
    const lineage = [_id, ...[...ancestors].reverse()];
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
    const category = categoryOf(p);
    return [
      {
        id: p._id.toHexString(),
        slug: p.slug,
        title: localize(p.title, locale),
        image: p.images[0]?.url ?? null,
        brand: brand
          ? { slug: brand.slug, name: localize(brand.name, locale) }
          : null,
        category: {
          slug: category.slug,
          name: localize(category.name, locale),
        },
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
