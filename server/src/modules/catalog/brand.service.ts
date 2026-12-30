import { trusted } from "mongoose";

import { NotFoundError } from "../../lib/errors.js";
import { localize, type Locale } from "../../lib/locale.js";
import { Brand } from "./brand.model.js";
import type {
  PublicBrand,
  PublicBrandDetail,
  PublicBrandIndex,
} from "./brand.types.js";
import { Category } from "./category.model.js";
import { Offer } from "./offer.model.js";
import { cardOffers } from "./product-card.service.js";
import { Product } from "./product.model.js";

const TOP_BRANDS = 8;

/** The first letter, without what dictionaries ignore: É is E, آ and أ are ا.
 * The Kurdish ئ is a letter of its own. */
function letterOf(name: string): string {
  const first = name.trim().charAt(0);
  if (!/\p{L}/u.test(first)) return "#";
  if (/[آأإ]/.test(first)) return "ا";
  return /\p{Script=Latin}/u.test(first)
    ? first.normalize("NFD").charAt(0).toUpperCase()
    : first;
}

/** Node has no Kurdish order and would put Latin names first. */
const collator = (locale: Locale) =>
  new Intl.Collator(locale === "ckb" ? "ar" : locale);

/** Active brands with a product on offer, with what both endpoints show. */
async function liveBrands(locale: Locale, filter: { slug?: string } = {}) {
  const [brands, categories] = await Promise.all([
    Brand.find({ ...filter, isActive: true })
      .select("name slug logo description")
      .lean(),
    Category.find({ isActive: true })
      .select("name shortName slug icon ancestors")
      .lean(),
  ]);
  const products = await Product.find({
    brandId: trusted({ $in: brands.map((b) => b._id) }),
    status: "approved",
  })
    .select({ brandId: 1, categoryId: 1, stats: 1, images: { $slice: 1 } })
    .lean();
  const ids = products.map((p) => p._id);
  const [offers, cards] = await Promise.all([
    Offer.find({ productId: trusted({ $in: ids }), status: "active" })
      .select("productId storeId")
      .lean(),
    cardOffers(ids),
  ]);

  const storesOf = Map.groupBy(offers, (o) => String(o.productId));
  const live = products.flatMap((product, i) => {
    const own = storesOf.get(String(product._id));
    return own
      ? {
          ...product,
          stores: own.map((o) => String(o.storeId)),
          onSale: cards[i]!.discountPct > 0,
        }
      : [];
  });
  const productsOf = Map.groupBy(live, (p) => String(p.brandId));
  const categoryOf = new Map(categories.map((c) => [String(c._id), c]));

  return brands.flatMap((doc) => {
    const own = productsOf.get(String(doc._id));
    if (!own) return [];

    /** Products per category, the best selling category first. */
    const shelves = (idOf: (p: (typeof live)[number]) => string | undefined) =>
      [...Map.groupBy(own, idOf)]
        .flatMap(([id, items]) => {
          const category = categoryOf.get(id ?? "");
          const sold = items.reduce((sum, p) => sum + p.stats.salesCount, 0);
          return category ? { category, sold, count: items.length } : [];
        })
        .sort(
          (a, b) =>
            b.sold - a.sold || a.category.slug.localeCompare(b.category.slug),
        );
    const topOf = (id: string) =>
      String(categoryOf.get(id)?.ancestors[0] ?? id);

    const name = localize(doc.name, locale);
    const brand: PublicBrand = {
      slug: doc.slug,
      name,
      logo: doc.logo ?? null,
      letter: letterOf(name),
      productCount: own.length,
      storeCount: new Set(own.flatMap((p) => p.stores)).size,
      // Ordered as the list's "Best selling" sort.
      topImages: own
        .toSorted(
          (a, b) =>
            b.stats.salesCount - a.stats.salesCount ||
            String(a._id).localeCompare(String(b._id)),
        )
        .flatMap((p) => p.images[0]?.url ?? [])
        .slice(0, 3),
      hasDeals: own.some((p) => p.onSale),
      departments: shelves((p) => topOf(String(p.categoryId))).map(
        ({ category: c }) => ({
          slug: c.slug,
          name: localize(c.shortName ?? c.name, locale),
        }),
      ),
      categories: shelves((p) => String(p.categoryId)).map(
        ({ category: c, count }) => ({
          slug: c.slug,
          name: localize(c.name, locale),
          shortName: localize(c.shortName ?? c.name, locale),
          icon: c.icon ?? null,
          productCount: count,
        }),
      ),
    };
    return { doc, brand, products: own };
  });
}

/** Every brand we sell, A to Z. */
export async function brandIndex(locale: Locale): Promise<PublicBrandIndex> {
  const live = await liveBrands(locale);
  const { compare } = collator(locale);
  const sold = new Map(
    live.map(({ brand, products }) => [
      brand.slug,
      products.reduce((sum, p) => sum + p.stats.sales30d, 0),
    ]),
  );
  return {
    brands: live
      .map(({ brand }) => brand)
      .sort((a, b) => compare(a.name, b.name)),
    top: [...sold]
      .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
      .slice(0, TOP_BRANDS)
      .map(([slug]) => slug),
  };
}

export async function brandDetail(
  slug: string,
  locale: Locale,
): Promise<PublicBrandDetail> {
  const [found] = await liveBrands(locale, { slug });
  if (!found) throw new NotFoundError("Brand not found");
  const { doc, brand, products } = found;
  const ratings = products.reduce((sum, p) => sum + p.stats.ratingCount, 0);
  const stars = products.reduce(
    (sum, p) => sum + p.stats.ratingAvg * p.stats.ratingCount,
    0,
  );
  return {
    ...brand,
    description: doc.description ? localize(doc.description, locale) : null,
    rating: {
      avg: ratings > 0 ? Math.round((stars / ratings) * 10) / 10 : 0,
      count: ratings,
    },
    dealCount: products.filter((p) => p.onSale).length,
  };
}
