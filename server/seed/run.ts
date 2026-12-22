// `pnpm db:seed:demo`: wipes the database and loads the deterministic demo
// data (PRD §18.3). Refuses production or a non-local database unless run
// with `--confirm` (the deploy phase seeds the demo database on purpose).
import mongoose from "mongoose";

import { EnvError, getEnv, type Env } from "../src/config/env.js";
import { connectDb, disconnectDb } from "../src/db/connect.js";
import { syncAllIndexes } from "../src/db/indexes.js";
import { storage } from "../src/lib/drivers/storage.js";
import { hashPassword } from "../src/lib/password.js";
import { checkDemoData } from "./check.js";
import type { SeedContext } from "./context.js";
import { CATALOG } from "./data/catalog.js";
import { imageNames } from "./data/products.js";
import { buildDemoData, insertDemoData } from "./demo.js";
import { copyImages, IMAGE_DIR, missingImages } from "./images.js";

const DEMO_PASSWORD = "Password123!";
const SELLER_PASSWORD = "seller";

function fail(message: string): never {
  console.error(`✖ ${message}`);
  process.exit(1);
}

function isLocal(uri: string): boolean {
  return uri
    .replace(/^mongodb(\+srv)?:\/\//, "")
    .split("/")[0]!
    .replace(/^.*@/, "")
    .split(",")
    .every((host) => /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host));
}

/** Production never gets the well-known local admin (as inventory-app). */
function adminProblem(env: Env, email: string, password: string) {
  if (env.NODE_ENV !== "production") return undefined;
  if (email.toLowerCase() === "admin@admin.com") {
    return "SEED_ADMIN_EMAIL=admin@admin.com is refused in production: use a real mailbox.";
  }
  if (password === "admin") {
    return "SEED_ADMIN_PASSWORD=admin is refused in production.";
  }
  return undefined;
}

async function main() {
  let env: Env;
  try {
    env = getEnv();
  } catch (error) {
    if (error instanceof EnvError) fail(error.message);
    throw error;
  }
  const confirmed = process.argv.includes("--confirm");
  if (env.NODE_ENV === "production" && !confirmed) {
    fail(
      "NODE_ENV=production: this wipes the database. Re-run with --confirm.",
    );
  }
  if (!isLocal(env.MONGODB_URI) && !confirmed) {
    fail(
      "MONGODB_URI is not a local database: this wipes it. Re-run with --confirm.",
    );
  }
  const { SEED_ADMIN_EMAIL: email, SEED_ADMIN_PASSWORD: password } = env;
  if (!email || !password) {
    fail(
      "Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD in server/.env (see .env.example).",
    );
  }
  const unsafe = adminProblem(env, email, password);
  if (unsafe) fail(unsafe);

  const ctx: SeedContext = {
    now: new Date(),
    adminEmail: email,
    adminPasswordHash: await hashPassword(password),
    demoPasswordHash: await hashPassword(DEMO_PASSWORD),
    sellerPasswordHash: await hashPassword(SELLER_PASSWORD),
  };
  const problems = checkDemoData(ctx);
  if (problems.length > 0) {
    fail(`Seed check failed:\n  ${problems.join("\n  ")}`);
  }

  const data = buildDemoData(ctx);
  const images = CATALOG.flatMap(imageNames);
  const missing = missingImages(images);
  if (missing.length > 0) {
    fail(
      `${missing.length} product images are missing from ${IMAGE_DIR}:\n  ${missing.map((n) => `${n}.webp`).join("\n  ")}`,
    );
  }

  await connectDb();
  const db = mongoose.connection.db;
  if (!db) fail("No database connection.");
  try {
    await db.dropDatabase();
    await insertDemoData(db, data);
    await copyImages(images, storage());
    // The drop removed them; a running server won't rebuild them until restart.
    await syncAllIndexes();

    console.log("Demo data loaded:");
    for (const [name, docs] of Object.entries(data)) {
      console.log(`  ${name.padEnd(12)} ${docs.length}`);
    }
    console.log(
      "✔ Seed check passed: two runs give the same data, specs and variants follow their categories, the totals match PRD §18.3, every reference resolves.",
    );
    console.log(
      [
        "Logins:",
        `  admin   ${email} / (SEED_ADMIN_PASSWORD)`,
        `  seller  mehranamanollah3040@gmail.com (TechHub) / ${SELLER_PASSWORD}; seller2…seller6@example.com / ${DEMO_PASSWORD}`,
        `  buyer   user@example.com, user2…user10@example.com / ${DEMO_PASSWORD}`,
      ].join("\n"),
    );
  } finally {
    await disconnectDb();
  }
}

await main();
