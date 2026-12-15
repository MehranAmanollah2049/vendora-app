import { describe, expect, it } from "vitest";

import { RateLimitError } from "../../src/lib/errors.js";
import { consume, RateLimit } from "../../src/lib/rate-limit.js";
import { useTestDb } from "../helpers/db.js";

useTestDb();

describe("consume", () => {
  const rule = { name: "test", limit: 2, windowSeconds: 60 };
  const at = (seconds: number) => new Date(Date.UTC(2026, 0, 1, 0, 0, seconds));

  it("allows the limit, then throws with the time left in the window", async () => {
    await consume(rule, "k", at(10));
    await consume(rule, "k", at(20));
    const error = await consume(rule, "k", at(45)).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(RateLimitError);
    expect((error as RateLimitError).retryAfterSeconds).toBe(15);
  });

  it("starts again in the next window", async () => {
    await consume(rule, "k", at(10));
    await consume(rule, "k", at(20));
    await expect(consume(rule, "k", at(30))).rejects.toThrow();
    await expect(consume(rule, "k", at(61))).resolves.toBeUndefined();
  });

  it("counts keys separately and stores them hashed", async () => {
    await consume(rule, "203.0.113.1", at(1));
    await consume(rule, "203.0.113.1", at(2));
    await expect(consume(rule, "198.51.100.7", at(3))).resolves.toBeUndefined();
    const ids = (await RateLimit.find().lean()).map((d) => d._id);
    expect(ids.join()).not.toContain("203.0.113.1");
  });

  it("counts every hit when they arrive at the same time", async () => {
    const results = await Promise.allSettled(
      Array.from({ length: 5 }, () => consume(rule, "burst", at(5))),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(2);
  });
});
