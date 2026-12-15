import mongoose from "mongoose";
import { afterAll, afterEach, beforeAll } from "vitest";

import { connectDb, disconnectDb } from "../../src/db/connect.js";
import { syncAllIndexes } from "../../src/db/indexes.js";

/** Connects this file to its own database, empties it after each test and
 * drops it at the end. */
export function useTestDb(): void {
  beforeAll(async () => {
    await connectDb();
    await syncAllIndexes();
  });
  afterEach(async () => {
    const db = mongoose.connection.db;
    if (!db) return;
    const collections = await db.collections();
    await Promise.all(collections.map((c) => c.deleteMany({})));
  });
  afterAll(async () => {
    await mongoose.connection.db?.dropDatabase();
    await disconnectDb();
  });
}
