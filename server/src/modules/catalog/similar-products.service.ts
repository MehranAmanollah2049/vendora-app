import { trusted, Types } from "mongoose";

import { NotFoundError } from "../../lib/errors.js";
import type { Locale } from "../../lib/locale.js";
import { Category } from "./category.model.js";
import { cardOffers, productCards } from "./product-card.service.js";
import type { PublicProductCard } from "./product-card.types.js";
import { Product } from "./product.model.js";

const SHOWN = 5;

/** The best sellers of the same category in stock, then of the categories
 * beside it when there are too few. */
export async function similarProducts(
  id: string,
  locale: Locale,
): Promise<PublicProductCard[]> {
  const _id = new Types.ObjectId(id);
  const product = await Product.findOne({ _id, status: "approved" })
    .select("categoryId")
    .lean();
  if (!product) throw new NotFoundError("Product not found");
  const { categoryId } = product;
  const bestOf = (categories: Types.ObjectId[], limit: number) =>
    Product.find({
      _id: trusted({ $ne: _id }),
      categoryId: trusted({ $in: categories }),
      status: "approved",
      "stats.inStock": true,
    })
      .sort({ "stats.salesCount": -1, _id: 1 })
      .limit(limit)
      .select("_id")
      .lean();

  const similar = await bestOf([categoryId], SHOWN);
  if (similar.length < SHOWN) {
    const own = await Category.findById(categoryId).select("parentId").lean();
    const beside = own?.parentId
      ? await Category.distinct("_id", {
          parentId: own.parentId,
          _id: trusted({ $ne: categoryId }),
        })
      : [];
    similar.push(...(await bestOf(beside, SHOWN - similar.length)));
  }
  return productCards(await cardOffers(similar.map((p) => p._id)), locale);
}
