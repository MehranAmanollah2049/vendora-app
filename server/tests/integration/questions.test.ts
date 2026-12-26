import mongoose, { Types } from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { buildDemoData, insertDemoData } from "../../seed/demo.js";
import { createApp } from "../../src/app.js";
import { Offer } from "../../src/modules/catalog/offer.model.js";
import { Notification } from "../../src/modules/notifications/notification.model.js";
import { Answer } from "../../src/modules/questions/answer.model.js";
import {
  approveAnswer,
  approveQuestion,
} from "../../src/modules/questions/question-approval.service.js";
import { Question } from "../../src/modules/questions/question.model.js";
import type {
  PublicAnswer,
  PublicOwnQuestions,
  PublicQuestion,
} from "../../src/modules/questions/question.types.js";
import { Vote } from "../../src/modules/reviews/vote.model.js";
import { Store } from "../../src/modules/stores/store.model.js";
import { User } from "../../src/modules/users/user.model.js";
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
const counts = Map.groupBy(data.questions, (q) => String(q.productId));
const [productKey, seeded] = [...counts].reduce((a, b) =>
  b[1].length > a[1].length ? b : a,
);
const productId = productKey;
const path = `/products/${productId}/questions`;

const get = (url: string, jar?: Jar) => {
  const req = request(app).get(`/api/v1${url}`);
  return jar ? req.set("Cookie", cookieHeader(jar)) : req;
};
const send = (
  method: "post" | "put" | "delete",
  url: string,
  jar: Jar,
  payload?: object,
) =>
  request(app)
    [method](`/api/v1${url}`)
    .set("Origin", APP_ORIGIN)
    .set("Cookie", cookieHeader(jar))
    .set("X-CSRF-Token", jar.csrf_token)
    .send(payload);

type Page<T> = { data: T[]; meta: { nextCursor: string | null } };
const questions = async (cursor = "") =>
  (await get(`${path}${cursor && `?cursor=${cursor}`}`).expect(200))
    .body as Page<PublicQuestion> & { meta: { total: number } };
const mine = async (jar: Jar) =>
  (
    (await get(`${path}/me`, jar).expect(200)).body as {
      data: PublicOwnQuestions;
    }
  ).data;
const idOf = (res: request.Response) =>
  new Types.ObjectId((res.body as { data: { id: string } }).data.id);

beforeEach(() =>
  insertDemoData(mongoose.connection.db!, data, { priceHistory: false }),
);

describe("the list", () => {
  it("pages the newest first, each with its most helpful answers", async () => {
    const first = await questions();
    expect(first.data).toHaveLength(Math.min(2, seeded.length));
    expect(first.meta.total).toBe(seeded.length);
    const seen: PublicQuestion[] = [...first.data];
    let cursor = first.meta.nextCursor;
    while (cursor) {
      const next = await questions(cursor);
      seen.push(...next.data);
      cursor = next.meta.nextCursor;
    }
    const dates = seen.map((q) => q.createdAt);
    expect(dates).toEqual([...dates].sort().reverse());
    expect(seen.map((q) => q.id).sort()).toEqual(
      seeded.map((q) => q._id.toHexString()).sort(),
    );
    const seller = seen.flatMap((q) => q.answers).find((a) => a.badge);
    expect(seller?.author).not.toMatch(/\.$/);
    expect(seller).toHaveProperty("authorPhoto");
  });

  it("pages a question's answers after the first two", async () => {
    // The newest, so it is on the first page.
    const question = seeded.reduce((a, b) =>
      b.createdAt > a.createdAt ? b : a,
    );
    const extra = Array.from({ length: 6 }, (_, i) => ({
      _id: new Types.ObjectId(),
      questionId: question._id,
      userId: data.users[i]!._id,
      body: `Answer ${i}`,
      status: "approved" as const,
      likes: i,
    }));
    await Answer.insertMany(extra);
    const known = await Answer.countDocuments({ questionId: question._id });
    const id = question._id.toHexString();
    const listed = (await questions()).data.find((q) => q.id === id)!;
    const shown = listed.answers;
    let cursor = listed.answersCursor;
    expect(shown.map((a) => a.body)).toEqual(["Answer 5", "Answer 4"]);
    const rest: PublicAnswer[] = [];
    while (cursor) {
      const page = (
        await get(`/questions/${id}/answers?cursor=${cursor}`).expect(200)
      ).body as Page<PublicAnswer>;
      rest.push(...page.data);
      cursor = page.meta.nextCursor;
    }
    expect(shown.length + rest.length).toBe(known);
  });

  it("refuses bad queries and what isn't public", async () => {
    await get(`${path}?cursor=x`).expect(422);
    await get(`${path}?a=1`).expect(422);
    await get(`/products/${"0".repeat(24)}/questions`).expect(404);
    await Question.updateOne({ _id: seeded[0]!._id }, { status: "hidden" });
    await get(`/questions/${seeded[0]!._id.toHexString()}/answers`).expect(404);
  });
});

describe("asking and answering", () => {
  let jar: Jar;
  let userId: Types.ObjectId;
  beforeEach(async () => {
    userId = (await createUser())._id;
    jar = await signIn(app);
  });

  it("a new question is only its author's until approved, then told", async () => {
    await send("post", path, jar, { body: "  " }).expect(422);
    const res = await send("post", path, jar, {
      body: "Does it come with a case?",
    }).expect(201);
    expect(res.body).toMatchObject({ data: { status: "pending" } });
    expect((await mine(jar)).questions).toEqual([
      {
        id: idOf(res).toHexString(),
        body: "Does it come with a case?",
        original: null,
        status: "pending",
      },
    ]);
    expect((await questions()).meta.total).toBe(seeded.length);

    await approveQuestion(idOf(res), "auto");
    await expect(approveQuestion(idOf(res), "auto")).rejects.toMatchObject({
      status: 409,
    });
    expect((await questions()).data[0]!.id).toBe(idOf(res).toHexString());
    await expect
      .poll(() =>
        Notification.countDocuments({ userId, type: "question.approved" }),
      )
      .toBe(1);
    const selling = new Set(
      (await Offer.find({ productId, status: "active" }).lean()).map((o) =>
        String(o.storeId),
      ),
    );
    const owners = (await Store.find().lean()).flatMap((s) =>
      s.ownerId && selling.has(String(s._id)) ? [String(s.ownerId)] : [],
    );
    await expect
      .poll(() => Notification.countDocuments({ type: "question.created" }))
      .toBe(new Set(owners).size);
  });

  it("an answer gets its badge, counts once approved and tells the asker", async () => {
    const question = seeded[0]!;
    const id = question._id.toHexString();
    const before = (await Question.findById(id).lean())!.answerCount;
    await send("post", `/questions/${id}/answers`, jar, { body: "" }).expect(
      422,
    );
    const res = await send("post", `/questions/${id}/answers`, jar, {
      body: "Yes, it does.",
    }).expect(201);
    expect((await mine(jar)).answers).toMatchObject([
      {
        questionId: id,
        badge: null,
        status: "pending",
        author: "Test P.",
        authorPhoto: null,
      },
    ]);
    const told = { userId: question.userId, type: "answer.created" };
    const toldBefore = await Notification.countDocuments(told);
    await approveAnswer(idOf(res), "auto");
    expect((await Question.findById(id).lean())!.answerCount).toBe(before + 1);
    await expect
      .poll(() => Notification.countDocuments(told))
      .toBe(toldBefore + 1);

    await send("delete", `/answers/${idOf(res).toHexString()}`, jar).expect(
      204,
    );
    expect((await Question.findById(id).lean())!.answerCount).toBe(before);
  });

  it("an admin's answer says Admin, a seller's of this product Seller", async () => {
    const id = seeded[0]!._id.toHexString();
    await User.updateOne({ _id: userId }, { role: "admin" });
    await send("post", `/questions/${id}/answers`, jar, { body: "Hi" }).expect(
      201,
    );
    const offer = (await Offer.findOne({ productId, status: "active" }))!;
    await User.updateOne(
      { _id: userId },
      { role: "user", storeId: offer.storeId },
    );
    await send("post", `/questions/${id}/answers`, jar, { body: "Ho" }).expect(
      201,
    );
    const badges = (await Answer.find({ userId }).sort({ _id: 1 }).lean()).map(
      (a) => a.badge,
    );
    expect(badges).toEqual(["admin", "seller"]);
  });

  it("an admin's question and answer are public at once", async () => {
    await User.updateOne({ _id: userId }, { role: "admin" });
    const asked = await send("post", path, jar, {
      body: "Does it come with a case?",
    }).expect(201);
    expect(asked.body).toMatchObject({ data: { status: "approved" } });
    const id = idOf(asked).toHexString();
    const answered = await send("post", `/questions/${id}/answers`, jar, {
      body: "Yes",
    }).expect(201);
    expect(answered.body).toMatchObject({ data: { status: "approved" } });
    const question = (await Question.findById(id).lean())!;
    expect(question).toMatchObject({ status: "approved", decidedBy: userId });
    expect(question.answerCount).toBe(1);
  });

  it("deletes only one's own, with answers and votes", async () => {
    const res = await send("post", path, jar, {
      body: "Is it waterproof at all?",
    }).expect(201);
    const id = idOf(res);
    await approveQuestion(id, "auto");
    await Answer.create({
      questionId: id,
      userId: data.users[0]!._id,
      body: "No.",
      status: "approved",
    });
    await send("put", `/votes/question/${id.toHexString()}`, jar, {
      value: 1,
    }).expect(200);
    await send(
      "delete",
      `/questions/${seeded[0]!._id.toHexString()}`,
      jar,
    ).expect(404);
    await send("delete", `/questions/${id.toHexString()}`, jar).expect(204);
    await send("delete", `/questions/${id.toHexString()}`, jar).expect(404);
    expect(await Answer.countDocuments({ questionId: id })).toBe(0);
    expect(await Vote.countDocuments({ targetId: id })).toBe(0);
  });

  it("votes on questions and answers, and lists them as the caller's", async () => {
    const question = seeded[0]!;
    const answer = data.answers.find((a) => a.questionId.equals(question._id))!;
    for (const [type, post] of [
      ["question", question],
      ["answer", answer],
    ] as const) {
      const url = `/votes/${type}/${post._id.toHexString()}`;
      expect(
        (await send("put", url, jar, { value: -1 }).expect(200)).body,
      ).toMatchObject({ data: { value: -1, dislikes: post.dislikes + 1 } });
    }
    expect((await mine(jar)).votes.map((v) => v.value)).toEqual([-1, -1]);
    await Answer.updateOne({ _id: answer._id }, { status: "pending" });
    await send("put", `/votes/answer/${answer._id.toHexString()}`, jar, {
      value: 1,
    }).expect(404);
  });
});

it("needs a session to post, delete or see one's own", async () => {
  await get(`${path}/me`).expect(401);
  for (const [method, url] of [
    ["post", path],
    ["post", `/questions/${"0".repeat(24)}/answers`],
    ["delete", `/questions/${"0".repeat(24)}`],
    ["delete", `/answers/${"0".repeat(24)}`],
  ] as const) {
    await request(app)
      [method](`/api/v1${url}`)
      .set("Origin", APP_ORIGIN)
      .send({ body: "Long enough question" })
      .expect(401);
  }
});
