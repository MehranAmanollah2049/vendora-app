import { trusted, Types } from "mongoose";

import { wantedWords } from "../../lib/drivers/speech.js";
import { afterResponse } from "../../lib/after-response.js";
import { localize, type L10n, type Locale } from "../../lib/locale.js";
import {
  normalizeSearch,
  searchTextOf,
  wordPatterns,
} from "../../lib/search.js";
import { Brand } from "../catalog/brand.model.js";
import { Category } from "../catalog/category.model.js";
import { Offer } from "../catalog/offer.model.js";
import { productCards } from "../catalog/product-card.service.js";
import type { ListProductsQuery } from "../catalog/product-list.schemas.js";
import { rankProducts } from "../catalog/product-list.service.js";
import { Product } from "../catalog/product.model.js";
import { activeBanners } from "../home/home.service.js";
import { LISTED } from "../stores/store-card.service.js";
import { Store } from "../stores/store.model.js";
import { understand } from "./heard.js";
import { SearchTerm } from "./search-term.model.js";
import type { HeardQuery } from "./search.schemas.js";
import type { PublicSuggestions, PublicTrending } from "./search.types.js";

const PRODUCTS = 4;
const CATEGORIES = 3;
const BRANDS = 4;
const TRENDING = 6;

function tally(ids: string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  return counts;
}
const idsIn = (counts: Map<string, number>) => ({
  _id: trusted({
    $in: [...counts.keys()]
      .filter((id) => Types.ObjectId.isValid(id))
      .map((id) => new Types.ObjectId(id)),
  }),
  isActive: true,
});

/** What the results page would find, in short (PRD §4.18): its first
 * products, the categories they are in, and the brands of that name. */
export async function suggest(
  q: string,
  locale: Locale,
): Promise<PublicSuggestions> {
  const { ranked } = await rankProducts({ q, attrs: {} }, locale);
  const rows = ranked.map(({ item }) => item);
  const words = wordPatterns(q);
  const named = ({ name }: { name: L10n }) => {
    const text = normalizeSearch(Object.values(name).join(" "));
    return words.every((word) => word.test(text));
  };

  const leaves = new Set(rows.map((row) => row.category?.id));
  const inCategory = tally(rows.flatMap((row) => row.category?.lineage ?? []));
  const inBrand = tally(rows.map((row) => row.brand));
  const [cards, categories, brands] = await Promise.all([
    productCards(
      rows.slice(0, PRODUCTS).map((row) => row.card),
      locale,
    ),
    Category.find(idsIn(inCategory)).select("name slug parentId").lean(),
    Brand.find(idsIn(inBrand)).select("name slug").lean(),
  ]);
  const nameOf = new Map(categories.map((c) => [String(c._id), c.name]));
  /** Most products first. */
  const byCount =
    (counts: Map<string, number>) =>
    (a: { _id: Types.ObjectId }, b: { _id: Types.ObjectId }) =>
      counts.get(String(b._id))! - counts.get(String(a._id))! ||
      String(a._id).localeCompare(String(b._id));

  return {
    products: cards.map(({ id, slug, title, image, price, stock }) => ({
      id,
      slug,
      title,
      image,
      price: stock > 0 ? price : null,
    })),
    categories: categories
      .filter((c) => leaves.has(String(c._id)) || named(c))
      .sort(
        (a, b) =>
          Number(named(b)) - Number(named(a)) || byCount(inCategory)(a, b),
      )
      .slice(0, CATEGORIES)
      .map((c) => {
        const parent = nameOf.get(String(c.parentId));
        return {
          slug: c.slug,
          name: localize(c.name, locale),
          parent: parent ? localize(parent, locale) : null,
        };
      }),
    brands: brands
      .filter(named)
      .sort(byCount(inBrand))
      .slice(0, BRANDS)
      .map((b) => ({
        slug: b.slug,
        name: localize(b.name, locale),
        productCount: inBrand.get(String(b._id))!,
      })),
  };
}

/**
 * Counts a search that found something, for the trending ones. Sorting,
 * filtering and scrolling its results isn't another search.
 * shortcut: the CDN answers repeats for a minute, so those aren't counted;
 * count from the client if the numbers ever have to be exact.
 */
export function countSearch({
  q,
  sort,
  attrs,
  facets,
  ...rest
}: ListProductsQuery) {
  void facets;
  const term = normalizeSearch(q ?? "");
  const narrowed =
    Object.keys(attrs).length > 0 ||
    Object.values(rest).some((value) => value !== undefined);
  if (term.length < 2 || narrowed || (sort && sort !== "relevance")) return;
  afterResponse("count search", async () => {
    await SearchTerm.updateOne(
      { term },
      { $inc: { count: 1 }, $set: { lastAt: new Date() } },
      { upsert: true },
    );
  });
}

export async function trending(locale: Locale): Promise<PublicTrending> {
  const [terms, banners] = await Promise.all([
    SearchTerm.find().sort({ count: -1, _id: 1 }).limit(TRENDING).lean(),
    activeBanners("search", locale),
  ]);
  return { terms: terms.map((t) => t.term), banner: banners[0] ?? null };
}

/** As many of the best selling products as a prompt holds. */
const NAMED = 300;

/** The products on offer, or their brands, or the stores: what search finds,
 * and by name. */
async function soldHere(only: HeardQuery["in"]) {
  if (only === "stores") {
    const stores = await Store.find(LISTED).select("name").lean();
    return {
      texts: stores.map((s) => searchTextOf([s.name])),
      names: () => Promise.resolve(stores.map((s) => s.name)),
    };
  }
  const onOffer = await Offer.distinct("productId", { status: "active" });
  const products = await Product.find({
    _id: trusted({ $in: onOffer }),
    status: "approved",
  })
    .select("searchText title brandId")
    .sort({ "stats.salesCount": -1, _id: 1 })
    .lean();
  if (!only) {
    return {
      texts: products.map((p) => p.searchText),
      names: async () => [
        ...(await shopNames()),
        ...products.slice(0, NAMED).map((p) => p.title.en),
      ],
    };
  }
  const brands = await Brand.find({
    _id: trusted({ $in: products.flatMap((p) => p.brandId ?? []) }),
    isActive: true,
  })
    .select("name")
    .sort({ _id: 1 })
    .lean();
  return {
    texts: brands.map((b) => searchTextOf(Object.values(b.name))),
    names: () => Promise.resolve(brands.map((b) => b.name.en)),
  };
}

/**
 * Voice search (PRD §4.18): what was said, in words that find something;
 * `null` when the shop has nothing like it. Matches by sound; when that leaves
 * words over, Gemini is asked what was meant, if `mayAsk`. Its answer goes
 * through the same matching, so it can't lead nowhere.
 * shortcut: compares with every product on offer, fine for a few thousand;
 * keep the word list in memory when the catalog grows.
 */
export async function whatWasSaid(
  guesses: string[],
  only: HeardQuery["in"],
  mayAsk: () => Promise<boolean>,
): Promise<string | null> {
  const { texts, names } = await soldHere(only);
  const bySound = understand(guesses.map(normalizeSearch), texts);
  if (bySound?.whole || !(await mayAsk())) return bySound?.text ?? null;
  const wanted = await wantedWords(guesses, await names());
  const byMeaning = understand([normalizeSearch(wanted)], texts);
  return (byMeaning ?? bySound)?.text ?? null;
}

/** The brands and categories, for whoever writes down Kurdish speech. */
export async function shopNames(): Promise<string[]> {
  const [brands, categories] = await Promise.all([
    Brand.find({ isActive: true }).select("name").lean(),
    Category.find({ isActive: true }).select("name").lean(),
  ]);
  return [
    ...brands.map((b) => b.name.en),
    ...categories.flatMap((c) => [c.name.en, localize(c.name, "ckb")]),
  ];
}
