import mongoose from "mongoose";
import { describe, expect, it } from "vitest";

import { afterCommit, inTransaction } from "../../src/lib/after-commit.js";
import { settleAfterResponse } from "../../src/lib/after-response.js";
import { useTestDb } from "../helpers/db.js";

useTestDb();

const Thing = mongoose.model(
  "AfterCommitThing",
  new mongoose.Schema({ name: String }),
);

describe("afterCommit", () => {
  it("runs the queued effects once the transaction commits", async () => {
    const ran: string[] = [];
    const result = await inTransaction(async (session) => {
      await Thing.create([{ name: "a" }], { session });
      afterCommit(session, "effect", async () => {
        // The write is visible: the effect runs after the commit.
        ran.push(String(await Thing.countDocuments()));
      });
      expect(ran).toEqual([]);
      return "done";
    });
    await settleAfterResponse();
    expect(result).toBe("done");
    expect(ran).toEqual(["1"]);
  });

  it("drops the effects when the transaction rolls back", async () => {
    const ran: string[] = [];
    await expect(
      inTransaction(async (session) => {
        await Thing.create([{ name: "a" }], { session });
        afterCommit(session, "effect", () => {
          ran.push("x");
          return Promise.resolve();
        });
        throw new Error("rollback");
      }),
    ).rejects.toThrow("rollback");
    await settleAfterResponse();
    expect(ran).toEqual([]);
    expect(await Thing.countDocuments()).toBe(0);
  });

  it("runs the effects once when the transaction is retried", async () => {
    let attempts = 0;
    let runs = 0;
    await inTransaction((session) => {
      afterCommit(session, "effect", () => {
        runs++;
        return Promise.resolve();
      });
      if (++attempts === 1) {
        // A write conflict: the driver retries the whole callback.
        const error = new mongoose.mongo.MongoServerError({
          message: "WriteConflict",
          errorLabels: ["TransientTransactionError"],
        });
        throw error;
      }
      return Promise.resolve();
    });
    await settleAfterResponse();
    expect(attempts).toBe(2);
    expect(runs).toBe(1);
  });

  it("refuses a session that inTransaction did not start", async () => {
    const session = await mongoose.startSession();
    expect(() =>
      afterCommit(session, "effect", () => Promise.resolve()),
    ).toThrow();
    await session.endSession();
  });
});
