import mongoose, { Types } from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { buildDemoData, insertDemoData } from "../../seed/demo.js";
import { createApp } from "../../src/app.js";
import { settleAfterResponse } from "../../src/lib/after-response.js";
import type { ModerationItem } from "../../src/modules/admin/admin.types.js";
import { Product } from "../../src/modules/catalog/product.model.js";
import { Notification } from "../../src/modules/notifications/notification.model.js";
import { Answer } from "../../src/modules/questions/answer.model.js";
import { Question } from "../../src/modules/questions/question.model.js";
import { Report } from "../../src/modules/reviews/report.model.js";
import { Review } from "../../src/modules/reviews/review.model.js";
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
const product = data.products.find((p) => p.status === "approved")!;
const store = data.stores.find((s) => !s.isPlatform)!;

const get = (jar: Partial<Jar>, path: string) =>
  request(app)
    .get(`/api/v1${path}`)
    .set("Origin", APP_ORIGIN)
    .set("Cookie", cookieHeader(jar));
const post = (jar: Partial<Jar>, path: string, body?: object) =>
  request(app)
    .post(`/api/v1${path}`)
    .set("Origin", APP_ORIGIN)
    .set("Cookie", cookieHeader(jar))
    .set("X-CSRF-Token", jar.csrf_token ?? "")
    .send(body);
type Body = {
  data: ModerationItem[];
  meta: { total: number; counts: Record<string, number> };
};

const REASON = "Links, ads or offers outside Vendora.";
let admin: Jar;
let user: Jar;
let authorId: Types.ObjectId;
let reviewId: string;
let questionId: Types.ObjectId;
beforeEach(async () => {
  await insertDemoData(mongoose.connection.db!, data, { priceHistory: false });
  await Promise.all(
    [Review, Question, Answer, Report].map((m) =>
      (m as typeof Review).deleteMany({}),
    ),
  );
  await createUser({ email: "boss@example.com", role: "admin" });
  admin = await signIn(app, "boss@example.com");
  authorId = (await createUser({ email: "buyer@example.com" }))._id;
  user = await signIn(app, "buyer@example.com");
  const [review] = await Review.create([
    {
      productId: product._id,
      userId: authorId,
      rating: 4,
      title: "Great sound",
      body: "Noise canceling is excellent.",
      isBuyer: true,
      storeId: store._id,
    },
  ]);
  reviewId = review!.id;
  questionId = (
    await Question.create({
      productId: product._id,
      userId: authorId,
      body: "Does it fold flat?",
      status: "approved",
    })
  )._id;
});

const ratingOf = async () =>
  (await Product.findById(product._id).lean())!.stats;
const told = (type: string) =>
  Notification.findOne({ userId: authorId, type }).lean();

describe("GET /api/v1/admin/moderation/:type", () => {
  it("is for admins only", async () => {
    await get({}, "/admin/moderation/review").expect(401);
    await get(user, "/admin/moderation/review").expect(403);
    await get(admin, "/admin/moderation/post").expect(422);
  });

  it("lists the waiting posts of a kind with the counts", async () => {
    const res = await get(admin, "/admin/moderation/review").expect(200);
    const body = res.body as Body;
    expect(body.data).toHaveLength(1);
    expect(body.data[0]).toMatchObject({
      id: reviewId,
      type: "review",
      rating: 4,
      title: "Great sound",
      badge: "buyer",
      author: { name: "Test Person" },
      product: { id: product._id.toHexString() },
      status: "pending",
      decided: null,
      reports: [],
      original: null,
    });
    expect(body.meta.counts).toEqual({ review: 1, question: 0, answer: 0 });
    const none = await get(admin, "/admin/moderation/review?q=battery");
    expect((none.body as Body).data).toEqual([]);
  });
});

describe("POST /api/v1/admin/moderation/:type/:id/…", () => {
  it("publishes a review, counts it and tells its author", async () => {
    await post(admin, `/admin/moderation/review/${reviewId}/approve`).expect(
      204,
    );
    await settleAfterResponse();
    expect(await ratingOf()).toMatchObject({ ratingAvg: 4, ratingCount: 1 });
    expect(await told("review.approved")).toBeTruthy();
    await post(admin, `/admin/moderation/review/${reviewId}/approve`).expect(
      409,
    );
    const res = await get(admin, "/admin/moderation/review?status=approved");
    expect((res.body as Body).data[0]!.decided).toMatchObject({
      by: "Test Person",
    });
  });

  it("rejects with the reason the author reads, and undoes it", async () => {
    await post(admin, `/admin/moderation/review/${reviewId}/reject`, {
      reason: "short",
    }).expect(422);
    await post(admin, `/admin/moderation/review/${reviewId}/reject`, {
      reason: REASON,
    }).expect(204);
    await settleAfterResponse();
    expect((await told("review.rejected"))?.params).toMatchObject({
      reason: REASON,
    });
    const mine = await get(user, "/me/reviews").expect(200);
    expect((mine.body as { data: { reason: string }[] }).data[0]!.reason).toBe(
      REASON,
    );
    await post(admin, `/admin/moderation/review/${reviewId}/reopen`).expect(
      204,
    );
    expect((await Review.findById(reviewId).lean())!.status).toBe("pending");
  });

  it("hides a published review out of the rating, closing its reports", async () => {
    await post(admin, `/admin/moderation/review/${reviewId}/approve`);
    await Report.create({
      targetType: "review",
      targetId: new Types.ObjectId(reviewId),
      storeId: store._id,
      userId: store.ownerId!,
      reason: "rude",
    });
    const listed = await get(admin, "/admin/moderation/review?status=approved");
    expect((listed.body as Body).data[0]!.reports).toMatchObject([
      { store: { name: store.name }, reason: "rude" },
    ]);
    await post(admin, `/admin/moderation/review/${reviewId}/hide`, {
      reason: REASON,
    }).expect(204);
    await settleAfterResponse();
    expect(await ratingOf()).toMatchObject({ ratingCount: 0 });
    expect(await Report.exists({ status: "open" })).toBeNull();
    expect(await told("review.hidden")).toBeTruthy();
    await post(admin, `/admin/moderation/review/${reviewId}/show`).expect(204);
    await settleAfterResponse();
    expect(await ratingOf()).toMatchObject({ ratingCount: 1 });
    expect(await told("review.shown")).toBeTruthy();
  });

  it("publishes an answer and tells the others who answered", async () => {
    const other = await createUser({ email: "other@example.com" });
    await Answer.create({
      questionId,
      userId: other._id,
      body: "Yes, it does.",
      status: "approved",
    });
    const pending = await Answer.create({
      questionId,
      userId: (await createUser({ email: "third@example.com" }))._id,
      body: "Yes, the cups turn flat.",
    });
    const res = await get(admin, "/admin/moderation/answer").expect(200);
    expect((res.body as Body).data[0]).toMatchObject({
      question: { body: "Does it fold flat?" },
    });
    await post(admin, `/admin/moderation/answer/${pending.id}/approve`).expect(
      204,
    );
    await settleAfterResponse();
    expect((await Question.findById(questionId).lean())!.answerCount).toBe(2);
    expect(
      await Notification.exists({ userId: other._id, type: "answer.added" }),
    ).toBeTruthy();
    expect(await told("answer.created")).toBeTruthy();
    await post(admin, `/admin/moderation/answer/${pending.id}/hide`, {
      reason: REASON,
    }).expect(204);
    expect((await Question.findById(questionId).lean())!.answerCount).toBe(1);
  });

  it("answers 404 for an unknown post", async () => {
    const id = new Types.ObjectId().toHexString();
    await post(admin, `/admin/moderation/question/${id}/approve`).expect(404);
    await post(admin, `/admin/moderation/review/${id}/show`).expect(404);
  });
});
