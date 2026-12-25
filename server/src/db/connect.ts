import mongoose from "mongoose";

import { getEnv } from "../config/env.js";

// NoSQL-injection guards for every query (PRD §6).
mongoose.set("strictQuery", true);
mongoose.set("sanitizeFilter", true);

type Cache = { promise?: Promise<typeof mongoose> };

// Cached on globalThis so warm serverless invocations and dev reloads reuse
// one connection instead of opening a new pool each time (PRD §16.2).
const globalCache = globalThis as typeof globalThis & {
  __vendoraMongo?: Cache;
};
const cache: Cache = (globalCache.__vendoraMongo ??= {});

/** Previews share the Atlas cluster but never production's data; a URI
 * without a database (Atlas gives one) means `vendora`, not Mongo's `test`. */
export function databaseName(uri: string, vercelEnv?: string): string {
  if (vercelEnv === "preview") return "vendora_preview";
  return /^mongodb(?:\+srv)?:\/\/[^/]+\/([^?]+)/.exec(uri)?.[1] ?? "vendora";
}

export function connectDb(): Promise<typeof mongoose> {
  if (!cache.promise) {
    const env = getEnv();
    cache.promise = mongoose
      .connect(env.MONGODB_URI, {
        dbName: databaseName(env.MONGODB_URI, env.VERCEL_ENV),
        maxPoolSize: env.NODE_ENV === "production" ? 5 : 10,
        serverSelectionTimeoutMS: 5000,
      })
      .catch((error: unknown) => {
        // Let the next call retry instead of caching the failure.
        cache.promise = undefined;
        throw error;
      });
  }
  return cache.promise;
}

export async function disconnectDb(): Promise<void> {
  await mongoose.disconnect();
  cache.promise = undefined;
}

/** True when the database answers a ping. */
export async function pingDb(): Promise<boolean> {
  const db = mongoose.connection.db;
  if (
    mongoose.connection.readyState !== mongoose.ConnectionStates.connected ||
    !db
  )
    return false;
  try {
    await db.admin().ping();
    return true;
  } catch {
    return false;
  }
}
