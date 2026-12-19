import { Types, type PipelineStage } from "mongoose";

import type { Locale } from "../../lib/locale.js";
import { normalizeSearch } from "../../lib/search.js";
import { Brand } from "./brand.model.js";
import { Category } from "./category.model.js";
import { Offer, onSaleAt, SALE_PERCENT } from "./offer.model.js";
import { cardOffers, productCards } from "./product-card.service.js";
import type { PublicProductCard } from "./product-card.types.js";
import type { ListProductsQuery, ProductSort } from "./product-list.schemas.js";
import { Product } from "./product.model.js";

const PAGE = 24;

const negative = (value: unknown) => ({ $multiply: [-1, value] });
const SALES = negative("$stats.salesCount");
/** A bare 0 would mean "leave this field out". */
const NONE = { $literal: 0 };

/** What each sort compares, the smallest first, then what breaks its ties. */
const SORTS: Record<ProductSort, [unknown, unknown]> = {
  relevance: [negative("$titleMatch"), SALES],
  "best-selling": [SALES, NONE],
  newest: [negative({ $toLong: "$createdAt" }), NONE],
  "most-viewed": [negative("$stats.viewCount"), SALES],
  "top-rated": [negative("$stats.ratingAvg"), negative("$stats.ratingCount")],
  "lowest-price": ["$best.price", SALES],
  "highest-price": [negative("$best.price"), SALES],
  "biggest-discount": [negative("$best.discountPct"), SALES],
};

/** A product's place in the list. MongoDB compares documents field by field,
 * in this order. */
type Rank = { soldOut: number; by: number; tie: number; id: Types.ObjectId };

const toCursor = ({ soldOut, by, tie, id }: Rank) =>
  [soldOut, by, tie, id.toHexString()].join("_");

function fromCursor(cursor: string): Rank {
  const [soldOut, by, tie, id] = cursor.split("_");
  return {
    soldOut: Number(soldOut),
    by: Number(by),
    tie: Number(tie),
    id: new Types.ObjectId(id),
  };
}

/** Every word starts a word of the text (PRD §4.18). Normalized words are
 * letters and digits only, so they are safe in a RegExp. */
const hasWords = (words: string[]) =>
  words.map((word) => new RegExp(`(^| )${word}`));

/** The filters as one `$match`; `null` when nothing can match. */
async function matching({ category, brand, q }: ListProductsQuery) {
  const and: Record<string, unknown>[] = [{ status: "approved" }];
  if (category) {
    const top = await Category.findOne({ slug: category, isActive: true })
      .select("_id")
      .lean();
    if (!top) return null;
    const below = await Category.find({ ancestors: top._id, isActive: true })
      .select("_id")
      .lean();
    and.push({ categoryId: { $in: [top, ...below].map((c) => c._id) } });
  }
  if (brand) {
    const found = await Brand.findOne({ slug: brand, isActive: true })
      .select("_id")
      .lean();
    if (!found) return null;
    and.push({ brandId: found._id });
  }
  if (q) {
    const words = normalizeSearch(q).split(" ").filter(Boolean);
    if (words.length === 0) return null;
    and.push(...hasWords(words).map((word) => ({ searchText: word })));
  }
  return { $and: and };
}

/** The matches with every word in their title, in any language. */
async function titleMatches(match: Record<string, unknown>, q: string) {
  const words = hasWords(normalizeSearch(q).split(" "));
  const found = await Product.aggregate<{
    _id: Types.ObjectId;
    title: Record<string, string>;
  }>([{ $match: match }, { $project: { title: 1 } }]);
  return found
    .filter(({ title }) => {
      const text = normalizeSearch(Object.values(title).join(" "));
      return words.every((word) => word.test(text));
    })
    .map((p) => p._id);
}

/**
 * One page of the products on offer (PRD §4.17), as cards. Prices and
 * discounts are sorted by what the cards show now, not by the cached stats:
 * a sale starts and ends by itself. Sold-out products come last in every
 * sort.
 */
export async function listProducts(
  query: ListProductsQuery,
  locale: Locale,
): Promise<{
  items: PublicProductCard[];
  nextCursor: string | null;
  total: number;
}> {
  const match = await matching(query);
  if (!match) return { items: [], nextCursor: null, total: 0 };

  // Without words there is nothing to be relevant to.
  const sort =
    query.sort && (query.q || query.sort !== "relevance")
      ? query.sort
      : query.q
        ? "relevance"
        : "best-selling";
  const inTitle =
    sort === "relevance" ? await titleMatches(match, query.q!) : [];
  const onSale = onSaleAt(new Date());
  const [by, tie] = SORTS[sort];

  const page: PipelineStage.FacetPipelineStage[] = [
    ...(query.cursor
      ? [{ $match: { rank: { $gt: fromCursor(query.cursor) } } }]
      : []),
    { $sort: { rank: 1 } },
    { $limit: PAGE + 1 },
  ];
  const [result] = await Product.aggregate<{
    page: { rank: Rank }[];
    count: { total: number }[];
  }>([
    { $match: match },
    {
      $lookup: {
        from: Offer.collection.name,
        localField: "_id",
        foreignField: "productId",
        pipeline: [
          { $match: { status: "active" } },
          {
            $project: {
              soldOut: { $cond: [{ $gt: ["$stock", 0] }, 0, 1] },
              price: { $cond: [onSale, "$salePrice", "$price"] },
              discountPct: { $cond: [onSale, SALE_PERCENT, 0] },
            },
          },
          { $sort: { soldOut: 1, price: 1, _id: 1 } },
          { $limit: 1 },
        ],
        as: "best",
      },
    },
    { $unwind: "$best" },
    { $set: { titleMatch: { $cond: [{ $in: ["$_id", inTitle] }, 1, 0] } } },
    {
      $project: {
        _id: 0,
        rank: { soldOut: "$best.soldOut", by, tie, id: "$_id" },
      },
    },
    { $facet: { page, count: [{ $count: "total" }] } },
  ]);

  const ranks = result!.page.map((row) => row.rank);
  const shown = ranks.slice(0, PAGE);
  return {
    items: await productCards(
      await cardOffers(shown.map((rank) => rank.id)),
      locale,
    ),
    nextCursor: ranks.length > PAGE ? toCursor(shown.at(-1)!) : null,
    total: result!.count[0]?.total ?? 0,
  };
}
