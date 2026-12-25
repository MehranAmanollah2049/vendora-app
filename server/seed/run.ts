// `pnpm db:seed:demo`: wipes the database and loads the deterministic demo
// data (PRD §18.3). Refuses production or a non-local database unless run
// with `--confirm` (the deploy phase seeds the demo database on purpose).
import { EnvError, getEnv, type Env } from "../src/config/env.js";
import { connectDb, disconnectDb } from "../src/db/connect.js";
import {
  DEMO_PASSWORD,
  DEMO_TOTP_SECRET,
  resetDemoData,
  SELLER_PASSWORD,
  TWO_FACTOR_EMAIL,
} from "./reset.js";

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

  await connectDb();
  try {
    let counts: Record<string, number>;
    try {
      counts = await resetDemoData({ email, password });
    } catch (error) {
      fail(error instanceof Error ? error.message : String(error));
    }
    console.log("Demo data loaded:");
    for (const [name, count] of Object.entries(counts)) {
      console.log(`  ${name.padEnd(12)} ${count}`);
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
        `  2FA     ${TWO_FACTOR_EMAIL}: authenticator-app key ${DEMO_TOTP_SECRET}`,
      ].join("\n"),
    );
  } finally {
    await disconnectDb();
  }
}

await main();
