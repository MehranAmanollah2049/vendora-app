// The whole demo data set, one generator per collection (PRD §18.3).
// Inserted as plain documents: the models arrive in later phases, and each
// adds a test that loads its seeded documents through the model.
import type { mongo } from "mongoose";

import type { SeedContext } from "./context.js";
import { buildBrands } from "./data/brands.js";
import { buildCategories } from "./data/categories.js";
import { buildSettings } from "./data/settings.js";
import { buildStores } from "./data/stores.js";
import { buildUsers } from "./data/users.js";

/** Collection names, as Mongoose will name the models' collections. */
export const DEMO_COLLECTIONS = {
  users: "users",
  stores: "stores",
  categories: "categories",
  brands: "brands",
  settings: "settings",
} as const;

export function buildDemoData(ctx: SeedContext) {
  return {
    users: buildUsers(ctx),
    stores: buildStores(ctx),
    categories: buildCategories(ctx),
    brands: buildBrands(ctx),
    settings: buildSettings(ctx),
  };
}

export type DemoData = ReturnType<typeof buildDemoData>;

export async function insertDemoData(db: mongo.Db, data: DemoData) {
  for (const [key, name] of Object.entries(DEMO_COLLECTIONS)) {
    await db.collection(name).insertMany(data[key as keyof DemoData]);
  }
}
