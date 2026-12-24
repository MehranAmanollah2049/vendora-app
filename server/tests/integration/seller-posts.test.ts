import mongoose, { Types } from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { insertDemoData } from "../../seed/demo.js";
import { Offer } from "../../src/modules/catalog/offer.model.js";
import { Notification } from "../../src/modules/notifications/notification.model.js";
import { Answer } from "../../src/modules/questions/answer.model.js";
import { Question } from "../../src/modules/questions/question.model.js";
import { Report } from "../../src/modules/reviews/report.model.js";
import { Review } from "../../src/modules/reviews/review.model.js";
import type {
  SellerPostsMeta,
  SellerQuestion,
  SellerReview,
} from "../../src/modules/seller/seller.types.js";
import { Store } from "../../src/modules/stores/store.model.js";
import { User } from "../../src/modules/users/user.model.js";
import { cookieHeader, createUser, signIn, type Jar } from "../helpers/auth.js";
import { app, b, data, send } from "../helpers/checkout.js";
import { useTestDb } from "../helpers/db.js";

useTestDb();
let seller: Jar;
let person: Types.ObjectId;
const SELLER = "seller@example.com";
const product = b.productId.toHexString();
/** A product the store has no offer on. */
const other = data.products.find(
  (p) =>
    p.status === "approved" &&
    !data.offers.some(
      (o) => o.productId.equals(p._id) && o.storeId.equals(b.storeId),
    ),
)!._id;

beforeEach(async () => {
  await insertDemoData(mongoose.connection.db!, data, { priceHistory: false });
  const owner = await createUser({ email: SELLER });
  await User.updateOne({ _id: owner._id }, { storeId: b.storeId });
  await Store.updateOne({ _id: b.storeId }, { ownerId: owner._id });
  seller = await signIn(app, SELLER);
  person = (await createUser({ email: "asker@example.com" }))._id;
  await Promise.all([
    Review.deleteMany({}),
    Question.deleteMany({}),
    Answer.deleteMany({}),
  ]);
});

const get = (path: string, jar?: Jar) => {
  const req = request(app).get(`/api/v1${path}`);
  return jar ? req.set("Cookie", cookieHeader(jar)) : req;
};
type Page<T> = { data: T[]; meta: SellerPostsMeta };
const page = <T>(res: { body: unknown }) => res.body as Page<T>;

const review = (more: object = {}) =>
  Review.create({
    productId: b.productId,
    userId: new Types.ObjectId(),
    rating: 5,
    title: "Great",
    body: "Works well",
    status: "approved",
    ...more,
  });
const question = (more: object = {}) =>
  Question.create({
    productId: b.productId,
    userId: person,
    body: "Does it fit?",
    status: "approved",
    ...more,
  });

describe("seller reviews and questions", () => {
  it("needs a store", async () => {
    await get("/seller/reviews").expect(401);
    const buyer = await createUser({ email: "buyer@example.com" });
    await get("/seller/reviews", await signIn(app, buyer.email)).expect(403);
  });

  it("lists approved reviews of the store's products, by stars", async () => {
    await review({ rating: 5, title: "Five" });
    await review({ rating: 2, title: "Two" });
    await review({ rating: 1, status: "pending" });
    await review({ productId: other, rating: 4 });

    const all = page<SellerReview>(
      await get(`/seller/reviews?product=${product}`, seller).expect(200),
    );
    expect(all.data.map((r) => r.title).sort()).toEqual(["Five", "Two"]);
    expect(all.data[0]).toMatchObject({
      original: null,
      product: { id: product },
    });
    expect(all.meta.products.some((p) => p.id === product)).toBe(true);
    expect(all.meta.products.some((p) => p.id === String(other))).toBe(false);

    const low = page<SellerReview>(
      await get(`/seller/reviews?product=${product}&stars=low`, seller),
    );
    expect(low.data.map((r) => r.title)).toEqual(["Two"]);
    expect(low.meta).toMatchObject({
      total: 1,
      summary: { avg: 3.5, count: 2, stars: { 5: 1, 2: 1 } },
    });
    const found = page<SellerReview>(
      await get(`/seller/reviews?product=${product}&q=fiv`, seller),
    );
    expect(found.data.map((r) => r.title)).toEqual(["Five"]);

    await get(`/seller/reviews?product=${String(other)}`, seller).expect(404);
    await get("/seller/reviews?stars=3", seller).expect(422);
  });

  it("answers a question: it waits under Unanswered until published", async () => {
    const q = await question();
    const list = (filter: string) =>
      get(`/seller/questions?product=${product}&filter=${filter}`, seller).then(
        (res) => page<SellerQuestion>(res),
      );

    expect((await list("unanswered")).data.map((x) => x.id)).toEqual([q.id]);
    await send(seller, "post", `/questions/${q.id}/answers`, {
      body: "Yes, it fits.",
    }).expect(201);

    const [waiting] = (await list("unanswered")).data;
    expect(waiting).toMatchObject({
      id: q.id,
      answered: false,
      answers: [
        {
          body: "Yes, it fits.",
          status: "pending",
          mine: true,
          badge: "seller",
        },
      ],
    });

    await Answer.updateMany({}, { status: "approved" });
    expect((await list("unanswered")).data).toEqual([]);
    expect((await list("answered")).data[0]).toMatchObject({
      id: q.id,
      answered: true,
    });

    // A rejected answer: to be answered again.
    await Answer.updateMany({}, { status: "rejected", reason: "Links" });
    const [again] = (await list("unanswered")).data;
    expect(again?.answers[0]).toMatchObject({
      status: "rejected",
      reason: "Links",
    });
    expect((await list("all")).meta.counts.unanswered).toBe(1);
  });

  it("shows others' answers only once published", async () => {
    const q = await question();
    await Answer.create([
      { questionId: q._id, userId: person, body: "Live", status: "approved" },
      { questionId: q._id, userId: person, body: "Waiting" },
    ]);
    await question({ status: "pending", body: "Not public" });
    const { data: qs } = page<SellerQuestion>(
      await get(`/seller/questions?filter=all&product=${product}`, seller),
    );
    expect(qs).toHaveLength(1);
    expect(qs[0]?.answers.map((a) => [a.body, a.mine])).toEqual([
      ["Live", false],
    ]);
  });

  it("reports a public post on its products, once while open", async () => {
    const r = await review();
    const report = (body: object) =>
      send(seller, "post", "/seller/reports", body);

    const first = await report({
      targetType: "review",
      targetId: r.id,
      reason: "spam",
    }).expect(201);
    const second = await report({
      targetType: "review",
      targetId: r.id,
      reason: "other",
      note: "Fake",
    }).expect(201);
    const idOf = (res: { body: unknown }) =>
      (res.body as { data: { id: string } }).data.id;
    expect(idOf(second)).toBe(idOf(first));
    expect(await Report.findById(idOf(first)).lean()).toMatchObject({
      storeId: b.storeId,
      reason: "other",
      note: "Fake",
      status: "open",
    });
    // The post stays up; each admin hears of it once.
    expect((await Review.findById(r._id))?.status).toBe("approved");
    const admins = await User.find({ role: "admin" }).select("_id").lean();
    expect(await Notification.countDocuments({ type: "report.created" })).toBe(
      admins.length,
    );

    const q = await question();
    await report({
      targetType: "question",
      targetId: q.id,
      reason: "rude",
    }).expect(201);
    const elsewhere = await review({ productId: other });
    const pending = await review({ status: "pending" });
    for (const target of [elsewhere, pending]) {
      await report({
        targetType: "review",
        targetId: target.id,
        reason: "spam",
      }).expect(404);
    }
    await report({
      targetType: "review",
      targetId: r.id,
      reason: "other",
    }).expect(422);
  });

  it("drops products the store no longer offers", async () => {
    await Offer.deleteMany({ storeId: b.storeId, productId: b.productId });
    await get(`/seller/reviews?product=${product}`, seller).expect(404);
  });
});
