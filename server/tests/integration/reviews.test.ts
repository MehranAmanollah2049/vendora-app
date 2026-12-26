import mongoose from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { buildDemoData, insertDemoData } from "../../seed/demo.js";
import { createApp } from "../../src/app.js";
import { Product } from "../../src/modules/catalog/product.model.js";
import { Review } from "../../src/modules/reviews/review.model.js";
import type {
  PublicOwnReview,
  PublicReview,
  PublicVote,
} from "../../src/modules/reviews/review.types.js";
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
const product = data.products.reduce((best, p) =>
  p.stats.ratingCount > best.stats.ratingCount ? p : best,
);
const seeded = data.reviews.filter((r) => r.productId.equals(product._id));
const path = `/products/${product._id.toHexString()}/reviews`;
const body = {
  rating: 1,
  recommend: "no",
  title: "Not good",
  pros: ["Cheap"],
  body: "It broke on day two.",
};

const get = (url: string, jar?: Jar) => {
  const req = request(app).get(`/api/v1${url}`);
  return jar ? req.set("Cookie", cookieHeader(jar)) : req;
};
const send = (
  method: "put" | "delete",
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

type Page = {
  data: PublicReview[];
  meta: {
    nextCursor: string | null;
    total: number;
    avg: number;
    stars: Record<string, number>;
  };
};
const page = async (query = "") =>
  (await get(`${path}?${query}`).expect(200)).body as Page;
async function all(query: string) {
  const seen: PublicReview[] = [];
  let cursor: string | null = "";
  do {
    const { data: items, meta }: Page = await page(
      `${query}${cursor && `&cursor=${cursor}`}`,
    );
    seen.push(...items);
    cursor = meta.nextCursor;
  } while (cursor);
  return seen;
}
const mine = async (jar: Jar) =>
  (
    (await get(`${path}/me`, jar).expect(200)).body as {
      data: { review: PublicOwnReview | null; votes: PublicVote[] };
    }
  ).data;

beforeEach(() =>
  insertDemoData(mongoose.connection.db!, data, { priceHistory: false }),
);

describe("the list", () => {
  it("pages through every sort, with the summary of all of them", async () => {
    await Review.updateOne({ _id: seeded[2]!._id }, { $set: { likes: 9 } });
    await Review.updateOne({ _id: seeded[0]!._id }, { $set: { dislikes: 9 } });
    await Review.updateOne(
      { _id: seeded[1]!._id },
      { $set: { isBuyer: false } },
    );

    const helpful = await all("sort=helpful&limit=2");
    expect(new Set(helpful.map((r) => r.id)).size).toBe(seeded.length);
    expect(helpful[0]!.id).toBe(seeded[2]!._id.toHexString());
    expect(helpful.at(-1)!.id).toBe(seeded[0]!._id.toHexString());

    const dates = (await all("sort=newest")).map((r) => r.createdAt);
    expect(dates).toEqual([...dates].sort().reverse());

    const buyers = (await all("sort=buyers")).map((r) => r.isBuyer);
    expect(buyers.lastIndexOf(true)).toBeLessThan(buyers.indexOf(false));

    const { data: first, meta } = await page();
    expect(first).toHaveLength(3);
    expect(meta).toMatchObject({
      total: seeded.length,
      avg: product.stats.ratingAvg,
    });
  });

  it("keeps the summary while filtered by stars", async () => {
    const { rating } = seeded[0]!;
    const { meta } = await page(`stars=${rating}`);
    const items = await all(`stars=${rating}`);
    expect(items.every((r) => r.rating === rating)).toBe(true);
    expect(items).toHaveLength(meta.stars[rating]!);
    expect(meta.total).toBe(seeded.length);
  });

  it("shows each author's photo, or none", async () => {
    const photo = "/api/v1/uploads/0f8fad5b-d9cb-469f-a165-70867728950e.webp";
    const reviewer = seeded[0]!.userId;
    await User.updateOne({ _id: reviewer }, { avatarUrl: photo });
    const items = await all("");
    const mine = items.find((r) => r.id === seeded[0]!._id.toHexString());
    expect(mine?.authorPhoto).toBe(photo);
    expect(items.filter((r) => r.authorPhoto === null).length).toBeGreaterThan(
      0,
    );
  });

  it("refuses bad queries and unknown products", async () => {
    for (const query of ["stars=6", "sort=x", "limit=11", "cursor=x", "a=1"]) {
      await get(`${path}?${query}`).expect(422);
    }
    await get(`/products/${"0".repeat(24)}/reviews`).expect(404);
  });
});

it("a new review is only its author's, until approved", async () => {
  await createUser();
  const jar = await signIn(app);
  expect(await mine(jar)).toEqual({ review: null, votes: [] });
  await send("put", `${path}/me`, jar, body).expect(201);
  expect((await mine(jar)).review).toMatchObject({
    ...body,
    cons: [],
    status: "pending",
  });
  expect((await page()).meta.total).toBe(seeded.length);

  // Again is an edit, and what was left out is gone.
  const { recommend: _, ...without } = body;
  await send("put", `${path}/me`, jar, { ...without, rating: 2 }).expect(200);
  expect((await mine(jar)).review).toMatchObject({
    rating: 2,
    recommend: null,
  });
  await send("delete", `${path}/me`, jar).expect(204);
  await send("delete", `${path}/me`, jar).expect(204);
  expect((await mine(jar)).review).toBeNull();
});

it("an admin's review is public at once, edits too", async () => {
  const admin = await createUser();
  await User.updateOne({ _id: admin._id }, { role: "admin" });
  const jar = await signIn(app);
  const res = await send("put", `${path}/me`, jar, body).expect(201);
  expect(res.body).toMatchObject({ data: { status: "approved" } });
  expect((await page()).meta.total).toBe(seeded.length + 1);
  await send("put", `${path}/me`, jar, { ...body, rating: 2 }).expect(200);
  expect((await mine(jar)).review).toMatchObject({
    rating: 2,
    status: "approved",
  });
});

describe("a public review of a buyer", () => {
  const own = seeded.find((r) => r.storeId)!;
  const ratings = async () => {
    const [p, s] = await Promise.all([
      Product.findById(product._id).lean(),
      Store.findById(own.storeId).lean(),
    ]);
    return { product: p!.stats, store: s!.rating };
  };
  const store = data.stores.find((s) => s._id.equals(own.storeId))!;
  let jar: Jar;
  beforeEach(async () => {
    const user = await createUser();
    await Review.updateOne({ _id: own._id }, { $set: { userId: user._id } });
    jar = await signIn(app);
  });

  it("leaves both ratings when edited, and keeps its store", async () => {
    await send("put", `${path}/me`, jar, body).expect(200);
    const { product: p, store: s } = await ratings();
    expect(p.ratingCount).toBe(seeded.length - 1);
    expect(s.count).toBe(store.rating.count - 1);
    const left = data.reviews.filter(
      (r) => r.storeId?.equals(store._id) && r !== own,
    );
    const avg = left.reduce((sum, r) => sum + r.rating, 0) / left.length;
    expect(s.avg).toBeCloseTo(avg, 2);
    expect((await all("")).map((r) => r.id)).not.toContain(
      own._id.toHexString(),
    );
    expect(await Review.findById(own._id).lean()).toMatchObject({
      isBuyer: true,
      storeId: own.storeId,
      status: "pending",
    });
  });

  it("leaves both ratings when deleted, with its votes", async () => {
    await send("put", `/votes/review/${own._id.toHexString()}`, jar, {
      value: 1,
    }).expect(200);
    await send("delete", `${path}/me`, jar).expect(204);
    const { product: p, store: s } = await ratings();
    expect(p.ratingCount).toBe(seeded.length - 1);
    expect(s.count).toBe(store.rating.count - 1);
    expect(await Vote.countDocuments()).toBe(0);
  });
});

describe("votes", () => {
  it("like, switch and take back, each counted once", async () => {
    await createUser();
    const jar = await signIn(app);
    const id = seeded[0]!._id.toHexString();
    const url = `/votes/review/${id}`;
    const vote = async (value: 1 | -1 | 0) =>
      (
        (
          await send(
            value ? "put" : "delete",
            url,
            jar,
            value ? { value } : undefined,
          ).expect(200)
        ).body as { data: PublicVote }
      ).data;
    const liked = { id, value: 1, likes: 1, dislikes: 0 };
    expect(await vote(1)).toEqual(liked);
    // Two at once, again: still one like.
    expect(await Promise.all([vote(1), vote(1)])).toEqual([liked, liked]);
    expect((await mine(jar)).votes).toEqual([liked]);
    expect(await vote(-1)).toEqual({ id, value: -1, likes: 0, dislikes: 1 });
    expect(await vote(0)).toEqual({ id, value: 0, likes: 0, dislikes: 0 });
    expect(await vote(0)).toEqual({ id, value: 0, likes: 0, dislikes: 0 });

    await send("put", url, jar, { value: 2 }).expect(422);
    await send("put", `/votes/store/${id}`, jar, { value: 1 }).expect(422);
    await Review.updateOne({ _id: id }, { $set: { status: "pending" } });
    await send("put", url, jar, { value: 1 }).expect(404);
  });

  it("need a session, like everything of one's own", async () => {
    await get(`${path}/me`).expect(401);
    for (const url of [`${path}/me`, `/votes/review/${"0".repeat(24)}`]) {
      for (const method of ["put", "delete"] as const) {
        await request(app)
          [method](`/api/v1${url}`)
          .set("Origin", APP_ORIGIN)
          .expect(401);
      }
    }
  });
});
