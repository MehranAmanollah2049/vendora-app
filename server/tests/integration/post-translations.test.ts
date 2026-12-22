import mongoose from "mongoose";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { buildDemoData, insertDemoData } from "../../seed/demo.js";
import { createApp } from "../../src/app.js";
import { getEnv } from "../../src/config/env.js";
import { settleAfterResponse } from "../../src/lib/after-response.js";
import { Answer } from "../../src/modules/questions/answer.model.js";
import { Question } from "../../src/modules/questions/question.model.js";
import type { PublicQuestion } from "../../src/modules/questions/question.types.js";
import { Review } from "../../src/modules/reviews/review.model.js";
import type {
  PublicOwnReview,
  PublicReview,
  PublicStoreReview,
} from "../../src/modules/reviews/review.types.js";
import { cookieHeader, createUser, signIn, type Jar } from "../helpers/auth.js";
import { useTestDb } from "../helpers/db.js";
import { APP_ORIGIN } from "../setup.js";

useTestDb();
const app = createApp();

const data = buildDemoData({
  now: new Date(),
  adminEmail: "admin@admin.com",
  adminPasswordHash: "unused",
  demoPasswordHash: "unused",
});
const product = data.products.find((p) =>
  data.questions.some((q) => q.productId.equals(p._id)),
)!;
const base = `/api/v1/products/${product._id.toHexString()}`;
const text = {
  title: "عالی بود",
  pros: ["سبک"],
  cons: ["گران"],
  body: "خیلی راضی هستم.",
};
const persian = { rating: 5, ...text };

let jar: Jar;
beforeEach(async () => {
  await insertDemoData(mongoose.connection.db!, data);
  await createUser();
  jar = await signIn(app);
});

const send = (method: "put" | "post", url: string, payload: object) =>
  request(app)
    [method](url)
    .set("Origin", APP_ORIGIN)
    .set("Cookie", cookieHeader(jar))
    .set("X-CSRF-Token", jar.csrf_token)
    .send(payload);

const reviewIn = async (locale: string, id: string) =>
  (
    (
      await request(app)
        .get(`${base}/reviews?sort=newest&limit=10`)
        .set("Accept-Language", locale)
        .expect(200)
    ).body as { data: PublicReview[] }
  ).data.find((r) => r.id === id)!;

describe("reviews", () => {
  it("read in the page's language, with the original beside a translation", async () => {
    const res = await send("put", `${base}/reviews/me`, persian).expect(201);
    const id = (res.body as { data: { id: string } }).data.id;
    await settleAfterResponse();
    await Review.updateOne({ _id: id }, { status: "approved" });

    expect(await reviewIn("en", id)).toMatchObject({
      title: "[en] عالی بود",
      pros: ["[en] سبک"],
      cons: ["[en] گران"],
      body: "[en] خیلی راضی هستم.",
      original: { lang: "fa", ...text },
    });
    expect(await reviewIn("fa", id)).toMatchObject({
      ...persian,
      original: null,
    });
    const own = (
      await request(app)
        .get(`${base}/reviews/me`)
        .set("Cookie", cookieHeader(jar))
        .set("Accept-Language", "ar")
        .expect(200)
    ).body as { data: { review: PublicOwnReview } };
    expect(own.data.review).toMatchObject({
      title: "[ar] عالی بود",
      original: { title: "عالی بود" },
    });
  });

  it("an edit is translated again", async () => {
    await send("put", `${base}/reviews/me`, persian).expect(201);
    await settleAfterResponse();
    await send("put", `${base}/reviews/me`, {
      ...persian,
      title: "Good",
      pros: [],
      cons: [],
      body: "Light and fast.",
    }).expect(200);
    await settleAfterResponse();
    expect(await Review.findOne({ title: "Good" }).lean()).toMatchObject({
      lang: "en",
      translations: {
        fa: { title: "[fa] Good", body: "[fa] Light and fast.", pros: [] },
      },
    });
  });

  it("a failed translation keeps the post as written", async () => {
    const env = getEnv();
    const was = [env.TRANSLATE_DRIVER, env.GEMINI_API_KEY] as const;
    env.TRANSLATE_DRIVER = "gemini";
    env.GEMINI_API_KEY = "test-key";
    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof fetch>()
        .mockResolvedValue(new Response("", { status: 429 })),
    );
    try {
      await send("put", `${base}/reviews/me`, persian).expect(201);
      await settleAfterResponse();
    } finally {
      vi.unstubAllGlobals();
      [env.TRANSLATE_DRIVER, env.GEMINI_API_KEY] = was;
    }
    const saved = await Review.findOne({ title: persian.title }).lean();
    expect(saved?.lang).toBeUndefined();
    await Review.updateOne({ _id: saved!._id }, { status: "approved" });
    expect(await reviewIn("en", saved!._id.toHexString())).toMatchObject({
      title: persian.title,
      original: null,
    });
  });

  it("store pages show the original beside a translation", async () => {
    const store = data.stores.find((s) =>
      data.reviews.some((r) => r.storeId?.equals(s._id)),
    )!;
    const res = await request(app)
      .get(`/api/v1/stores/${store.slug}/reviews`)
      .set("Accept-Language", "ckb")
      .expect(200);
    const [first] = (res.body as { data: PublicStoreReview[] }).data;
    const written = data.reviews.find(
      (r) => r._id.toHexString() === first!.id,
    )!;
    // Demo reviews are written in en or fa, so ckb is always a translation.
    expect(first).toMatchObject({
      title: written.translations.ckb!.title,
      original: {
        lang: written.lang,
        title: written.title,
        body: written.body,
      },
    });
  });
});

afterEach(() => vi.unstubAllGlobals());

describe("questions and answers", () => {
  it("read in the page's language", async () => {
    const question = data.questions.find((q) =>
      q.productId.equals(product._id),
    )!;
    await send("post", `${base}/questions`, { body: "جعبه دارد؟" }).expect(201);
    await send(
      "post",
      `/api/v1/questions/${question._id.toHexString()}/answers`,
      { body: "بله، دارد." },
    ).expect(201);
    await settleAfterResponse();
    await Question.updateMany({}, { status: "approved" });
    await Answer.updateMany({}, { status: "approved" });

    const list = (
      (
        await request(app)
          .get(`${base}/questions`)
          .set("Accept-Language", "ckb")
          .expect(200)
      ).body as { data: PublicQuestion[] }
    ).data;
    expect(list[0]).toMatchObject({
      body: "[ckb] جعبه دارد؟",
      original: { lang: "fa", body: "جعبه دارد؟" },
    });
    const answers = (
      (
        await request(app)
          .get(`/api/v1/questions/${question._id.toHexString()}/answers`)
          .set("Accept-Language", "en")
          .expect(200)
      ).body as { data: PublicQuestion["answers"] }
    ).data;
    expect(answers.map((a) => a.body)).toContain("[en] بله، دارد.");
  });
});
