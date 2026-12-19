import type { Types } from "mongoose";

import { localize, type Locale } from "../../lib/locale.js";
import { Brand } from "./brand.model.js";
import { Category } from "./category.model.js";
import type { PublicCategory, PublicTopCategory } from "./category.types.js";

/** How many brands a top category's menu names. */
const MENU_BRANDS = 8;

/** What one brand sells in one leaf category. */
type Shelf = {
  _id: { category: Types.ObjectId; brand: Types.ObjectId | null };
  products: number;
  maxDiscount: number;
  /** Its newest product with a photo. */
  newest: { _id: Types.ObjectId; createdAt: Date; image?: string | null };
};

/** Approved products with an active offer, counted per leaf and brand, with
 * the biggest sale running now.
 * shortcut: raw collections, until products and offers have models (4A). */
function liveShelves(): Promise<Shelf[]> {
  const now = new Date();
  const onSale = {
    $and: [
      { $gt: ["$stock", 0] },
      { $gt: ["$salePrice", 0] },
      { $lte: ["$saleStartsAt", now] },
      { $gt: ["$saleEndsAt", now] },
    ],
  };
  const percent = {
    $multiply: [
      100,
      { $divide: [{ $subtract: ["$price", "$salePrice"] }, "$price"] },
    ],
  };
  return Category.db
    .collection("offers")
    .aggregate<Shelf>([
      { $match: { status: "active" } },
      {
        $group: {
          _id: "$productId",
          maxDiscount: {
            // Rounds halves up, as the product cards do; `$round` doesn't.
            $max: {
              $cond: [onSale, { $floor: { $add: [percent, 0.5] } }, 0],
            },
          },
        },
      },
      {
        $lookup: {
          from: "products",
          localField: "_id",
          foreignField: "_id",
          as: "product",
        },
      },
      { $unwind: "$product" },
      { $match: { "product.status": "approved" } },
      {
        $set: { hasImage: { $gt: [{ $first: "$product.images.url" }, null] } },
      },
      {
        $group: {
          _id: { category: "$product.categoryId", brand: "$product.brandId" },
          products: { $sum: 1 },
          maxDiscount: { $max: "$maxDiscount" },
          newest: {
            $top: {
              sortBy: { hasImage: -1, "product.createdAt": -1, _id: 1 },
              output: {
                _id: "$_id",
                createdAt: "$product.createdAt",
                image: { $first: "$product.images.url" },
              },
            },
          },
        },
      },
    ])
    .toArray();
}

const newestImage = (shelves: Shelf[]) =>
  shelves
    .map((s) => s.newest)
    .filter((n) => n.image)
    .sort(
      (a, b) =>
        b.createdAt.getTime() - a.createdAt.getTime() ||
        String(a._id).localeCompare(String(b._id)),
    )[0]?.image ?? null;

/** The whole tree in menu order. A switched-off category hides its subtree. */
export async function categoryTree(
  locale: Locale,
): Promise<PublicTopCategory[]> {
  const [categories, brands, shelves] = await Promise.all([
    Category.find({ isActive: true })
      .select("name shortName slug parentId icon image")
      .sort({ order: 1, _id: 1 })
      .lean(),
    Brand.find({ isActive: true }).select("name slug").lean(),
    liveShelves(),
  ]);

  const childrenOf = Map.groupBy(categories, (c) => String(c.parentId));
  const shelvesOf = Map.groupBy(shelves, (s) => String(s._id.category));

  type Branch = { category: PublicCategory; shelves: Shelf[] };
  const build = (c: (typeof categories)[number]): Branch => {
    const children = (childrenOf.get(String(c._id)) ?? []).map(build);
    const all = [
      ...(shelvesOf.get(String(c._id)) ?? []),
      ...children.flatMap((child) => child.shelves),
    ];
    return {
      shelves: all,
      category: {
        slug: c.slug,
        name: localize(c.name, locale),
        shortName: localize(c.shortName ?? c.name, locale),
        icon: c.icon ?? null,
        image: c.image ?? newestImage(all),
        productCount: all.reduce((sum, s) => sum + s.products, 0),
        children: children.map((child) => child.category),
      },
    };
  };

  return (childrenOf.get("null") ?? []).map((top) => {
    const { category, shelves } = build(top);
    const sold = new Map<string, number>();
    for (const { _id, products } of shelves) {
      const id = String(_id.brand);
      sold.set(id, (sold.get(id) ?? 0) + products);
    }
    return {
      ...category,
      maxDiscount: Math.max(0, ...shelves.map((s) => s.maxDiscount)),
      brands: brands
        .filter((b) => sold.has(String(b._id)))
        .sort(
          (a, b) =>
            sold.get(String(b._id))! - sold.get(String(a._id))! ||
            a.slug.localeCompare(b.slug),
        )
        .slice(0, MENU_BRANDS)
        .map((b) => ({ slug: b.slug, name: localize(b.name, locale) })),
    };
  });
}
