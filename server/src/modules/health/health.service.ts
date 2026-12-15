import { API_VERSION } from "../../config/api.js";
import { getEnv } from "../../config/env.js";
import { connectDb, pingDb } from "../../db/connect.js";
import type { Health } from "./health.types.js";

async function isDbUp(): Promise<boolean> {
  try {
    // Connects on demand (serverless has no boot step) and retries after a
    // failed attempt, since a failed connection is not cached.
    await connectDb();
  } catch {
    return false;
  }
  return pingDb();
}

export async function getHealth(): Promise<Health> {
  return {
    api: "up",
    db: (await isDbUp()) ? "up" : "down",
    apiVersion: API_VERSION,
    commit: getEnv().VERCEL_GIT_COMMIT_SHA ?? "local",
  };
}
