import { trusted, Types } from "mongoose";

import { ValidationError } from "../../lib/errors.js";
import { localize, type Locale } from "../../lib/locale.js";
import { requestSummary } from "../reviews/review-summary.service.js";
import { Category } from "./category.model.js";
import { cardOffers, productCards } from "./product-card.service.js";
import type { PublicComparison } from "./product-compare.types.js";
import { publicSpec, withInherited } from "./product-detail.service.js";
import { Product } from "./product.model.js";

/** 2–4 products of one leaf category side by side (PRD §12.12). */
export async function compareProducts(
  ids: string[],
  locale: Locale,
): Promise<PublicComparison> {
  const found = await Product.find({
    _id: trusted({ $in: ids.map((id) => new Types.ObjectId(id)) }),
    status: "approved",
  })
    .select("categoryId specs stats reviewSummary")
    .lean();
  const byId = new Map(found.map((p) => [String(p._id), p]));
  const products = ids.flatMap((id) => byId.get(id) ?? []);
  const [first] = products;
  // A product that left the shop is left out: a shared link still opens.
  if (!first || products.length < 2) {
    throw new ValidationError({ ids: "At least 2 products are needed" });
  }
  if (products.some((p) => !p.categoryId.equals(first.categoryId))) {
    throw new ValidationError({ ids: "Must be in one category" });
  }
  products.forEach(requestSummary);

  const offers = await cardOffers(products.map((p) => p._id));
  const [cards, { defs }] = await Promise.all([
    productCards(offers, locale),
    Category.findById(first.categoryId)
      .select("name slug ancestors attributes")
      .lean()
      .then(withInherited),
  ]);
  const shown = [...defs.values()].filter((d) =>
    products.some((p) => p.specs[d.key] !== undefined),
  );
  return {
    category: cards[0]!.category,
    products: cards.map((card) => {
      const { specs, stats, reviewSummary } = byId.get(card.id)!;
      return {
        ...card,
        offerId:
          offers
            .find((o) => o.productId.toHexString() === card.id)
            ?.offerId?.toHexString() ?? null,
        sales30d: stats.sales30d,
        sellerCount: stats.sellerCount,
        specs: Object.fromEntries(
          shown.flatMap((d) => {
            const value = specs[d.key];
            return value === undefined
              ? []
              : [[d.key, publicSpec(d, value, locale)]];
          }),
        ),
        pros: (reviewSummary?.pros ?? []).map((pro) => localize(pro, locale)),
        con: reviewSummary?.con ? localize(reviewSummary.con, locale) : null,
      };
    }),
    groups: [...Map.groupBy(shown, (d) => d.group.en).values()].map(
      (group) => ({
        name: localize(group[0]!.group, locale),
        attributes: group.map(({ key, name, better }) => ({
          key,
          name: localize(name, locale),
          better,
        })),
      }),
    ),
  };
}
