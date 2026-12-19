import type { Types } from "mongoose";

import { localize, type L10n, type Locale } from "../../lib/locale.js";
import { Category } from "../catalog/category.model.js";
import { categoryTree } from "../catalog/category.service.js";
import type { PublicCategory } from "../catalog/category.types.js";
import { productCards } from "../catalog/product-card.service.js";
import type { CardOffer } from "../catalog/product-card.types.js";
import type {
  PublicBanner,
  PublicCategoryTile,
  PublicHome,
} from "./home.types.js";

const DEPARTMENT_TILES = 4;
/** Twice what the strip shows, so it stays full while deals run out. */
const DEALS = 8;
const DEAL_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

// shortcut: raw collections here, until banners, settings, products and
// offers have models (4A and the admin phase).
const collection = <T extends object>(name: string) =>
  Category.db.collection<T>(name);

async function homeBanners(locale: Locale): Promise<PublicBanner[]> {
  const banners = await collection<{
    _id: Types.ObjectId;
    placement: string;
    image: L10n;
    link: string;
    title?: L10n;
    order: number;
    isActive: boolean;
  }>("banners")
    .find({ placement: "home", isActive: true })
    .sort({ order: 1, _id: 1 })
    .toArray();
  return banners.map((b) => ({
    id: b._id.toHexString(),
    title: b.title ? localize(b.title, locale) : null,
    image: localize(b.image, locale),
    link: b.link,
  }));
}

/** Offers on sale that end within 7 days, the biggest discount first; one per
 * product. */
async function flashDeals(now: Date) {
  return collection("offers")
    .aggregate<CardOffer & { saleEndsAt: Date; soldPct: number }>([
      {
        $match: {
          status: "active",
          stock: { $gt: 0 },
          salePrice: { $gt: 0 },
          saleStartsAt: { $lte: now },
          saleEndsAt: {
            $gt: now,
            $lte: new Date(now.getTime() + DEAL_WINDOW_MS),
          },
        },
      },
      {
        $set: {
          discountPct: {
            // Rounds halves up; `$round` doesn't.
            $floor: {
              $add: [
                {
                  $multiply: [
                    100,
                    {
                      $divide: [
                        { $subtract: ["$price", "$salePrice"] },
                        "$price",
                      ],
                    },
                  ],
                },
                0.5,
              ],
            },
          },
        },
      },
      { $sort: { discountPct: -1, salePrice: 1, _id: 1 } },
      { $group: { _id: "$productId", offer: { $first: "$$ROOT" } } },
      {
        $lookup: {
          from: "products",
          localField: "_id",
          foreignField: "_id",
          as: "product",
        },
      },
      { $match: { "product.status": "approved" } },
      { $sort: { "offer.discountPct": -1, "offer.saleEndsAt": 1, _id: 1 } },
      { $limit: DEALS },
      {
        $project: {
          _id: 0,
          productId: "$_id",
          price: "$offer.salePrice",
          oldPrice: "$offer.price",
          discountPct: "$offer.discountPct",
          stock: "$offer.stock",
          // Of what the sale started with. `stock` is above 0 here.
          soldPct: {
            $floor: {
              $multiply: [
                100,
                {
                  $divide: [
                    { $ifNull: ["$offer.saleSold", 0] },
                    {
                      $add: [
                        { $ifNull: ["$offer.saleSold", 0] },
                        "$offer.stock",
                      ],
                    },
                  ],
                },
              ],
            },
          },
          saleEndsAt: "$offer.saleEndsAt",
        },
      },
    ])
    .toArray();
}

/** Each category's photos by slug: its own (set by admins), then those of its
 * newest in-stock products, anywhere below it. */
async function categoryPhotos() {
  const [categories, products] = await Promise.all([
    Category.find().select("slug ancestors image").lean(),
    collection("products")
      .find({
        status: "approved",
        "stats.inStock": true,
        "images.0": { $exists: true },
      })
      .sort({ createdAt: -1, _id: 1 })
      .project<{ categoryId: Types.ObjectId; images: { url: string }[] }>({
        categoryId: 1,
        images: { $slice: 1 },
      })
      .toArray(),
  ]);
  const byId = new Map(
    categories.map((c) => [String(c._id), { ...c, newest: [] as string[] }]),
  );
  for (const p of products) {
    const leaf = byId.get(String(p.categoryId));
    for (const id of leaf ? [leaf._id, ...leaf.ancestors] : []) {
      byId.get(String(id))?.newest.push(p.images[0]!.url);
    }
  }
  return new Map([...byId.values()].map((c) => [c.slug, c]));
}

/** A department card's 4 tiles (every card has the same number, PRD §14.6):
 * its subcategories with the most products. One with too few shows the level
 * below them; still one short, the last tile is the department itself. */
function departmentTiles(
  top: PublicCategory,
  inStock: (list: PublicCategory[]) => PublicCategory[],
  newest: (c: PublicCategory) => string[],
): PublicCategoryTile[] | null {
  let tiles = inStock(top.children).map((c) => ({ c, name: c.shortName }));
  if (tiles.length < DEPARTMENT_TILES) {
    const below = top.children.flatMap((c) =>
      c.children.length > 0 ? c.children : [c],
    );
    if (below.length > top.children.length) {
      // Full names: "Men's Shoes" and "Women's Shoes" share a short one.
      tiles = inStock(below).map((c) => ({ c, name: c.name }));
    }
  }
  const shown = tiles
    .slice(0, DEPARTMENT_TILES)
    .map(({ c, name }) => ({ slug: c.slug, name, image: newest(c)[0]! }));
  if (shown.length === DEPARTMENT_TILES - 1) {
    const image = newest(top).find(
      (url) => !shown.some((t) => t.image === url),
    );
    if (image) shown.push({ slug: top.slug, name: top.shortName, image });
  }
  return shown.length === DEPARTMENT_TILES ? shown : null;
}

/** The home page's data in one answer (PRD §4.21). */
export async function homePage(locale: Locale): Promise<PublicHome> {
  const [banners, tree, photos, deals, settings] = await Promise.all([
    homeBanners(locale),
    categoryTree(locale),
    categoryPhotos(),
    flashDeals(new Date()),
    collection<{ freeShippingOver: number | null }>("settings").findOne(),
  ]);
  const cards = await productCards(deals, locale);

  const newest = (c: PublicCategory) => photos.get(c.slug)?.newest ?? [];
  const inStock = (list: PublicCategory[]) =>
    list
      .filter((c) => newest(c).length > 0)
      .sort((a, b) => b.productCount - a.productCount);

  return {
    banners,
    // The main categories, in menu order.
    categories: tree
      .filter((top) => newest(top).length > 0)
      .map((c) => ({
        slug: c.slug,
        name: c.shortName,
        image: photos.get(c.slug)?.image ?? newest(c)[0]!,
        productCount: c.productCount,
      })),
    departments: tree.flatMap((top) => {
      const card = departmentTiles(top, inStock, newest);
      return card ? [{ slug: top.slug, name: top.shortName, tiles: card }] : [];
    }),
    deals: cards.map((card) => {
      const deal = deals.find((d) => d.productId.toHexString() === card.id)!;
      return {
        ...card,
        soldPct: deal.soldPct,
        saleEndsAt: deal.saleEndsAt.toISOString(),
      };
    }),
    freeShippingOver: settings?.freeShippingOver ?? null,
  };
}
