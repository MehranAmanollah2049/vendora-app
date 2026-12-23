import mongoose, { type Types } from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { buildDemoData, insertDemoData } from "../../seed/demo.js";
import { createApp } from "../../src/app.js";
import { Answer } from "../../src/modules/questions/answer.model.js";
import { Question } from "../../src/modules/questions/question.model.js";
import type { PublicMyQuestion } from "../../src/modules/questions/question.types.js";
import { Review } from "../../src/modules/reviews/review.model.js";
import type { PublicMyReview } from "../../src/modules/reviews/review.types.js";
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
const [p1, p2, p3] = data.products;

type Meta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  counts: { reviews: number; questions: number };
};
const get = <T>(url: string, jar?: Jar, status = 200) => {
  const req = request(app).get(`/api/v1${url}`);
  return (jar ? req.set("Cookie", cookieHeader(jar)) : req)
    .expect(status)
    .then((res) => res.body as { data: T[]; meta: Meta });
};

let userId: Types.ObjectId;
let jar: Jar;
const at = (day: number) => new Date(Date.UTC(2026, 11, day));

beforeEach(async () => {
  await insertDemoData(mongoose.connection.db!, data, { priceHistory: false });
  userId = (await createUser())._id;
  jar = await signIn(app);
  const review = { userId, rating: 4, title: "Good", body: "Fine." };
  await Review.create([
    { ...review, productId: p1!._id, status: "pending", createdAt: at(3) },
    {
      ...review,
      productId: p2!._id,
      status: "rejected",
      reason: "Links aren't allowed.",
      createdAt: at(2),
    },
    {
      ...review,
      productId: p3!._id,
      status: "hidden",
      reason: "It had a phone number.",
      lang: "fa",
      translations: {
        en: { title: "Good", body: "Fine.", pros: [], cons: [] },
      },
      title: "خوب",
      body: "خوبه.",
      createdAt: at(1),
    },
  ]);
  const [asked] = await Question.create([
    {
      userId,
      productId: p1!._id,
      body: "Does it fold?",
      status: "approved",
      answerCount: 2,
    },
    {
      userId,
      productId: p2!._id,
      body: "Call me?",
      status: "rejected",
      reason: "No phone numbers.",
    },
  ]);
  await Answer.create([
    {
      questionId: asked!._id,
      userId,
      body: "Yes.",
      status: "approved",
      likes: 3,
    },
    { questionId: asked!._id, userId, body: "No.", status: "approved" },
    {
      questionId: asked!._id,
      userId,
      body: "Maybe.",
      status: "pending",
      likes: 9,
    },
  ]);
});

describe("GET /me/reviews", () => {
  it("needs a session", async () => {
    await get("/me/reviews", undefined, 401);
  });

  it("lists every status, newest first, with the reason and the original", async () => {
    const { data: reviews, meta } = await get<PublicMyReview>(
      "/me/reviews",
      jar,
    );
    expect(meta).toEqual({
      page: 1,
      limit: 20,
      total: 3,
      totalPages: 1,
      counts: { reviews: 3, questions: 2 },
    });
    expect(reviews.map((r) => [r.status, r.reason])).toEqual([
      ["pending", null],
      ["rejected", "Links aren't allowed."],
      ["hidden", "It had a phone number."],
    ]);
    expect(reviews[0]!.product).toMatchObject({
      id: p1!._id.toHexString(),
      slug: p1!.slug,
    });
    expect(reviews[2]).toMatchObject({
      title: "Good",
      original: { lang: "fa", title: "خوب" },
    });
  });

  it("shows only the caller's and rejects a bad page", async () => {
    await createUser({ email: "other@example.com" });
    const other = await signIn(app, "other@example.com");
    expect((await get("/me/reviews", other)).data).toEqual([]);
    await get("/me/reviews?page=0", jar, 422);
  });

  it("forgets the reason once the review is edited", async () => {
    await request(app)
      .put(`/api/v1/products/${p2!._id.toHexString()}/reviews/me`)
      .set("Origin", APP_ORIGIN)
      .set("Cookie", cookieHeader(jar))
      .set("X-CSRF-Token", jar.csrf_token)
      .send({ rating: 5, title: "Better now", body: "Fixed it." })
      .expect(200);
    const edited = await Review.findOne({ userId, productId: p2!._id }).lean();
    expect(edited).toMatchObject({ status: "pending" });
    expect(edited?.reason).toBeUndefined();
  });
});

describe("GET /me/questions", () => {
  it("lists every status with the most helpful public answer", async () => {
    const { data: questions, meta } = await get<PublicMyQuestion>(
      "/me/questions",
      jar,
    );
    expect(meta.total).toBe(2);
    const fold = questions.find((q) => q.body === "Does it fold?")!;
    expect(fold).toMatchObject({
      status: "approved",
      reason: null,
      answerCount: 2,
      answer: { body: "Yes.", likes: 3 },
    });
    expect(questions.find((q) => q.body === "Call me?")).toMatchObject({
      status: "rejected",
      reason: "No phone numbers.",
      answer: null,
    });
  });
});

describe("PATCH /questions/:id and /answers/:id", () => {
  const patch = (url: string, as: Jar, body: unknown) =>
    request(app)
      .patch(`/api/v1${url}`)
      .set("Origin", APP_ORIGIN)
      .set("Cookie", cookieHeader(as))
      .set("X-CSRF-Token", as.csrf_token)
      .send({ body });

  it("puts an edited question back in review without its reason", async () => {
    const refused = await Question.findOne({ body: "Call me?" }).lean();
    await patch(
      `/questions/${refused!._id.toHexString()}`,
      jar,
      "Fold it?",
    ).expect(200);
    const now = await Question.findById(refused!._id).lean();
    expect(now).toMatchObject({ body: "Fold it?", status: "pending" });
    expect(now?.reason).toBeUndefined();
  });

  it("takes an edited public answer out of the count", async () => {
    const yes = await Answer.findOne({ body: "Yes." }).lean();
    await patch(`/answers/${yes!._id.toHexString()}`, jar, "Yes, flat.").expect(
      200,
    );
    expect(await Answer.findById(yes!._id).lean()).toMatchObject({
      body: "Yes, flat.",
      status: "pending",
    });
    expect((await Question.findById(yes!.questionId).lean())?.answerCount).toBe(
      1,
    );
  });

  it("is only the author's, and checks the text", async () => {
    const q = await Question.findOne({ body: "Does it fold?" }).lean();
    await createUser({ email: "other@example.com" });
    const other = await signIn(app, "other@example.com");
    await patch(`/questions/${q!._id.toHexString()}`, other, "Mine?").expect(
      404,
    );
    await patch(`/questions/${q!._id.toHexString()}`, jar, " ").expect(422);
    await request(app)
      .patch(`/api/v1/questions/${q!._id.toHexString()}`)
      .set("Origin", APP_ORIGIN)
      .send({ body: "Hi" })
      .expect((res) => expect([401, 403]).toContain(res.status));
  });
});
