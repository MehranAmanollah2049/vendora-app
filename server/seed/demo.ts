// The whole demo data set, one generator per collection (PRD §18.3).
// Inserted as plain documents: the models arrive in later phases, and each
// adds a test that loads its seeded documents through the model.
import type { mongo } from "mongoose";

import type { SeedContext } from "./context.js";
import { buildAddresses } from "./data/addresses.js";
import { buildBanners } from "./data/banners.js";
import { buildBrands } from "./data/brands.js";
import { buildCategories } from "./data/categories.js";
import { buildCommunity } from "./data/community.js";
import { buildDiscountCodes } from "./data/discounts.js";
import { buildLists } from "./data/lists.js";
import { buildNotifications } from "./data/notifications.js";
import { buildOrders } from "./data/orders.js";
import { buildOffers, buildPriceHistory } from "./data/offers.js";
import { buildSubmissions } from "./data/submissions.js";
import { buildProducts } from "./data/products.js";
import { buildSearchTerms } from "./data/search-terms.js";
import { buildSettings } from "./data/settings.js";
import { fillStats } from "./data/stats.js";
import { buildStoreLikes } from "./data/store-likes.js";
import { buildStories } from "./data/stories.js";
import { buildStores } from "./data/stores.js";
import { buildUsers } from "./data/users.js";
import { buildVisits } from "./data/visits.js";
import { buildWallets } from "./data/wallets.js";

/** Collection names, as Mongoose will name the models' collections. */
export const DEMO_COLLECTIONS = {
  users: "users",
  addresses: "addresses",
  stores: "stores",
  storeLikes: "storelikes",
  categories: "categories",
  brands: "brands",
  settings: "settings",
  products: "products",
  variants: "variants",
  offers: "offers",
  pricePoints: "pricepoints",
  orders: "orders",
  shipments: "shipments",
  reviews: "reviews",
  questions: "questions",
  answers: "answers",
  notifications: "notifications",
  banners: "banners",
  visits: "visits",
  favoriteLists: "favoritelists",
  searchTerms: "searchterms",
  discountCodes: "discountcodes",
  accounts: "accounts",
  ledgerEntries: "ledgerentries",
  // Kept apart from `products`… so the seeded catalog stays all approved.
  submittedProducts: "products",
  submittedVariants: "variants",
  submittedOffers: "offers",
  suggestions: "producteditsuggestions",
  stories: "stories",
  storyLikes: "storylikes",
  storyComments: "storycomments",
  storyCommentLikes: "storycommentlikes",
  storyViews: "storyviews",
  highlights: "highlights",
} as const;

export function buildDemoData(ctx: SeedContext) {
  const users = buildUsers(ctx);
  const stores = buildStores(ctx);
  const categories = buildCategories(ctx);
  const brands = buildBrands(ctx);
  const { products, variants } = buildProducts(ctx, categories, brands);
  const offers = buildOffers(ctx, products, variants);
  const { reviews, questions, answers } = buildCommunity(
    ctx,
    products,
    offers,
    categories,
    stores,
    users,
  );
  const addresses = buildAddresses(users);
  const settings = buildSettings(ctx);
  const { orders, shipments } = buildOrders(ctx, {
    products,
    variants,
    offers,
    categories,
    stores,
    addresses,
    settings,
    reviews,
  });
  const storeLikes = buildStoreLikes(ctx, stores, users);
  fillStats(ctx, products, offers, reviews, stores);
  // Each category shows the photo of the first product in its subtree.
  for (const c of categories) {
    const p = products.find((x) => {
      const leaf = categories.find((l) => l._id.equals(x.categoryId))!;
      return (
        leaf._id.equals(c._id) || leaf.ancestors.some((a) => a.equals(c._id))
      );
    });
    if (p) c.image = p.images[0]!.url;
  }
  return {
    users,
    addresses,
    stores,
    storeLikes,
    categories,
    brands,
    settings,
    products,
    variants,
    offers,
    pricePoints: buildPriceHistory(ctx, offers),
    orders,
    shipments,
    reviews,
    questions,
    answers,
    notifications: buildNotifications(ctx, {
      products,
      users,
      stores,
      reviews,
      questions,
      answers,
    }),
    banners: buildBanners(ctx, products),
    visits: buildVisits(ctx, users, products),
    favoriteLists: buildLists(ctx, users, products),
    searchTerms: buildSearchTerms(ctx),
    discountCodes: buildDiscountCodes(ctx),
    ...buildWallets(ctx, shipments, stores),
    ...buildSubmissions(ctx, products, variants, offers),
    ...buildStories(ctx, stores, products, offers, users),
  };
}

export type DemoData = ReturnType<typeof buildDemoData>;

/** `priceHistory: false` leaves out the ~38k price points, most of the insert
 * time: tests that don't read the price history pass it. */
export async function insertDemoData(
  db: mongo.Db,
  data: DemoData,
  { priceHistory = true } = {},
) {
  for (const [key, name] of Object.entries(DEMO_COLLECTIONS)) {
    if (key === "pricePoints" && !priceHistory) continue;
    await db.collection(name).insertMany(data[key as keyof DemoData]);
  }
}
