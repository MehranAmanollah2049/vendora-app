// Wipes the database and loads the demo data (PRD §18.3): `pnpm
// db:seed:demo` and the admin's "Reset demo data" (10O) both run it.
import mongoose from "mongoose";

import { syncAllIndexes } from "../src/db/indexes.js";
import { storage } from "../src/lib/drivers/storage.js";
import { authSettings } from "../src/config/auth.js";
import { hashPassword } from "../src/lib/password.js";
import { generateStories } from "../src/modules/stories/auto-stories.service.js";
import { sealSecret } from "../src/lib/secret-box.js";
import { checkDemoData } from "./check.js";
import type { SeedContext } from "./context.js";
import { BRANDS, brandLogo, slugOf } from "./data/brands.js";
import { CATALOG } from "./data/catalog.js";
import { imageNames } from "./data/products.js";
import { SELLER_STORES, storeLogo } from "./data/stores.js";
import { buildDemoData, insertDemoData } from "./demo.js";
import { copyImages, IMAGE_DIR, missingImages } from "./images.js";

export const DEMO_PASSWORD = "Password123!";
export const SELLER_PASSWORD = "seller";
/** The authenticator-app secret of `TWO_FACTOR_EMAIL`, listed in the README
 * so anyone can try the app-code step. */
export const DEMO_TOTP_SECRET = "VENDORADEMOTWOFA";
export const TWO_FACTOR_EMAIL = "user2@example.com";

/** Checks the data first, so a broken seed never wipes anything. Needs a
 * connected database. Returns each collection's count. */
export async function resetDemoData(admin: {
  email: string;
  password: string;
}): Promise<Record<string, number>> {
  const ctx: SeedContext = {
    now: new Date(),
    adminEmail: admin.email,
    adminPasswordHash: await hashPassword(admin.password),
    demoPasswordHash: await hashPassword(DEMO_PASSWORD),
    sellerPasswordHash: await hashPassword(SELLER_PASSWORD),
    twoFactorSecret: sealSecret(DEMO_TOTP_SECRET, authSettings().totpKey),
  };
  const problems = checkDemoData(ctx);
  if (problems.length > 0) {
    throw new Error(`Seed check failed:\n  ${problems.join("\n  ")}`);
  }
  const data = buildDemoData(ctx);
  const images = [
    ...CATALOG.flatMap(imageNames),
    ...SELLER_STORES.map((s) => storeLogo(s.slug)),
    ...BRANDS.map(([en]) => brandLogo(slugOf(en))),
  ];
  const missing = missingImages(images);
  if (missing.length > 0) {
    throw new Error(
      `${missing.length} seed images are missing from ${IMAGE_DIR}:\n  ${missing.map((n) => `${n}.webp`).join("\n  ")}`,
    );
  }
  const db = mongoose.connection.db;
  if (!db) throw new Error("No database connection.");
  // Collection by collection: Atlas's readWrite user (production) may not dropDatabase.
  for (const { name } of await db
    .listCollections({}, { nameOnly: true })
    .toArray()) {
    if (!name.startsWith("system.")) await db.dropCollection(name);
  }
  await insertDemoData(db, data);
  await copyImages(images, storage());
  // The drop removed them; a running server won't rebuild them until restart.
  await syncAllIndexes();
  const counts = Object.fromEntries(
    Object.entries(data).map(([name, docs]) => [name, docs.length]),
  );
  // The live stories are the generator's, a fresh batch on every reset
  // (owner, 2026-12-30): the seed has only the highlights' older ones.
  counts.stories! += await generateStories(ctx.now.getTime());
  return counts;
}
