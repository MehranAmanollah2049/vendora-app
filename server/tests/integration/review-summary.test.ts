import mongoose, { trusted } from "mongoose";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { buildDemoData, insertDemoData } from "../../seed/demo.js";
import { createApp } from "../../src/app.js";
import { getEnv } from "../../src/config/env.js";
import { settleAfterResponse } from "../../src/lib/after-response.js";
import type { PublicProductDetail } from "../../src/modules/catalog/product-detail.types.js";
import { Product } from "../../src/modules/catalog/product.model.js";
import {
  parseSummary,
  summarizeReviews,
} from "../../src/modules/reviews/review-summary.service.js";
import { Review } from "../../src/modules/reviews/review.model.js";
import { useTestDb } from "../helpers/db.js";

useTestDb();
const app = createApp();

const data = buildDemoData({
  now: new Date(),
  adminEmail: "admin@admin.com",
  adminPasswordHash: "unused",
  demoPasswordHash: "unused",
});
const product = data.products.find((p) => p.stats.ratingCount >= 3)!;
const count = product.stats.ratingCount;
const summary = {
  en: "Buyers love the battery.",
  fa: "خریداران باتری را دوست دارند.",
};

const detail = async (locale = "en") =>
  (
    (
      await request(app)
        .get(`/api/v1/products/${product.slug}`)
        .set("Accept-Language", locale)
        .expect(200)
    ).body as { data: PublicProductDetail }
  ).data;

const gemini = vi.fn<typeof fetch>();
const key = getEnv().GEMINI_API_KEY;
const answers = (text: string) =>
  gemini.mockResolvedValue(
    Response.json({ candidates: [{ content: { parts: [{ text }] } }] }),
  );

beforeEach(async () => {
  await insertDemoData(mongoose.connection.db!, data, { priceHistory: false });
  vi.stubGlobal("fetch", gemini.mockReset());
  getEnv().GEMINI_API_KEY = "test-key";
});
afterEach(() => {
  vi.unstubAllGlobals();
  getEnv().GEMINI_API_KEY = key;
});

describe("AI review summary", () => {
  it("is made from the approved reviews and shown in the page's language", async () => {
    answers(JSON.stringify(summary));
    await summarizeReviews(product._id);
    const prompt = gemini.mock.calls[0]![1]!.body as string;
    const seeded = data.reviews.find((r) => r.productId.equals(product._id))!;
    expect(prompt).toContain(JSON.stringify(seeded.title).slice(1, -1));
    expect((await detail()).reviewSummary).toEqual({ text: summary.en, count });
    expect((await detail("fa")).reviewSummary?.text).toBe(summary.fa);
    // Arabic was missing: English stands in.
    expect((await detail("ar")).reviewSummary?.text).toBe(summary.en);
  });

  it("is first asked for when the page is opened, without a key never", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    try {
      answers(JSON.stringify(summary));
      getEnv().GEMINI_API_KEY = undefined;
      expect((await detail()).reviewSummary).toBeNull();
      await settleAfterResponse();
      await vi.runAllTimersAsync();
      expect(gemini).not.toHaveBeenCalled();

      getEnv().GEMINI_API_KEY = "test-key";
      await detail();
      await settleAfterResponse();
      await vi.runAllTimersAsync();
    } finally {
      vi.useRealTimers();
    }
    await vi.waitFor(async () =>
      expect((await detail()).reviewSummary?.text).toBe(summary.en),
    );
  });

  it("keeps the old one when Gemini fails or answers nonsense", async () => {
    answers(JSON.stringify(summary));
    await summarizeReviews(product._id);
    answers("not json");
    await summarizeReviews(product._id);
    gemini.mockRejectedValue(new TypeError("fetch failed"));
    await summarizeReviews(product._id);
    expect((await detail()).reviewSummary?.text).toBe(summary.en);
  });

  it("goes away below 3 approved reviews", async () => {
    answers(JSON.stringify(summary));
    await summarizeReviews(product._id);
    const keep = await Review.find({ productId: product._id }).limit(2);
    await Review.deleteMany({
      productId: product._id,
      _id: trusted({ $nin: keep.map((r) => r._id) }),
    });
    gemini.mockClear();
    await summarizeReviews(product._id);
    expect(gemini).not.toHaveBeenCalled();
    expect(
      (await Product.findById(product._id).lean())!.reviewSummary,
    ).toBeNull();
  });

  it("needs English in the answer", () => {
    expect(() => parseSummary('{"fa":"x"}')).toThrow();
    expect(parseSummary('{"en":" a ","ckb":""}')).toEqual({
      text: { en: "a" },
      pros: [],
      con: null,
    });
  });

  it("keeps up to 2 pros and a con that have English", () => {
    const answer = {
      en: "a",
      pros: [
        { en: "Battery", fa: "باتری" },
        { fa: "x" },
        { en: "b" },
        { en: "c" },
      ],
      con: { en: "Heavy" },
    };
    expect(parseSummary(JSON.stringify(answer))).toEqual({
      text: { en: "a" },
      pros: [{ en: "Battery", fa: "باتری" }, { en: "b" }],
      con: { en: "Heavy" },
    });
  });
});
