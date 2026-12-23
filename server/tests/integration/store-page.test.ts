import mongoose from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { buildDemoData, insertDemoData } from "../../seed/demo.js";
import { createApp } from "../../src/app.js";
import type { PublicProductCard } from "../../src/modules/catalog/product-card.types.js";
import type { PublicFacets } from "../../src/modules/catalog/product-facets.types.js";
import { Offer } from "../../src/modules/catalog/offer.model.js";
import { Order } from "../../src/modules/orders/order.model.js";
import { Shipment } from "../../src/modules/orders/shipment.model.js";
import { Review } from "../../src/modules/reviews/review.model.js";
import { shortName } from "../../src/modules/reviews/review.service.js";
import type {
  PublicReviewable,
  PublicStoreReview,
} from "../../src/modules/reviews/review.types.js";
import { StoreLike } from "../../src/modules/stores/store-like.model.js";
import { Store } from "../../src/modules/stores/store.model.js";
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
const techhub = data.stores.find((s) => s.slug === "techhub")!;

const get = (path: string, jar?: Jar) => {
  const req = request(app).get(`/api/v1${path}`);
  return jar ? req.set("Cookie", cookieHeader(jar)) : req;
};
const send = (
  method: "put" | "delete",
  path: string,
  jar: Jar,
  body?: object,
) =>
  request(app)
    [method](`/api/v1${path}`)
    .set("Origin", APP_ORIGIN)
    .set("Cookie", cookieHeader(jar))
    .set("X-CSRF-Token", jar.csrf_token)
    .send(body);

beforeEach(() =>
  insertDemoData(mongoose.connection.db!, data, { priceHistory: false }),
);

it("the seeded documents validate through their models", async () => {
  await Promise.all([
    ...data.reviews.map((r) => new Review(r).validate()),
    ...data.orders.map((o) => new Order(o).validate()),
    ...data.shipments.map((s) => new Shipment(s).validate()),
    ...data.storeLikes.map((l) => new StoreLike(l).validate()),
  ]);
  for (const s of data.stores) {
    expect(s.rating.count, s.slug).toBeGreaterThan(0);
  }
});

it("shows a store, but not a suspended or unknown one", async () => {
  const res = await get("/stores/techhub").expect(200);
  expect(res.headers["cache-control"]).toContain("public");
  expect((res.body as { data: object }).data).toMatchObject({
    slug: "techhub",
    businessType: "company",
    returnDays: techhub.returnDays,
    shipsInDays: techhub.stats.shipsInDays,
    createdAt: techhub.createdAt.toISOString(),
    likes: techhub.likes,
  });
  await Store.updateOne({ slug: "techhub" }, { $set: { status: "suspended" } });
  for (const path of ["", "/products", "/reviews"]) {
    await get(`/stores/techhub${path}`).expect(404);
  }
  await get("/stores/nobody").expect(404);
});

it("lists the store's products at its own price, with the usual filters", async () => {
  type List = {
    data: PublicProductCard[];
    meta: { total: number; facets: PublicFacets };
  };
  const list = async (query = "") =>
    (await get(`/stores/techhub/products?facets=1${query}`).expect(200))
      .body as List;
  const all = await list();
  expect(all.meta.total).toBe(techhub.stats.productCount);
  expect(all.meta.facets.sellers.map((s) => s.slug)).toEqual(["techhub"]);

  // Cheaper elsewhere, and sold out here: neither is this store's.
  const card = all.data[0]!;
  const productId = new mongoose.Types.ObjectId(card.id);
  await Offer.updateMany(
    { productId },
    { $set: { price: 100 }, $unset: { salePrice: 1 } },
  );
  await Offer.updateMany(
    { productId, storeId: techhub._id },
    { $set: { price: 777_00 } },
  );
  const find = async () =>
    (await list(`&q=${encodeURIComponent(card.title)}`)).data.find(
      (p) => p.id === card.id,
    );
  expect(await find()).toMatchObject({ price: 777_00 });
  await Offer.updateMany(
    { productId, storeId: techhub._id },
    { $set: { stock: 0 } },
  );
  expect(await find()).toMatchObject({ stock: 0, colors: { options: [] } });
  await get("/stores/techhub/products?nope=1").expect(422);
});

describe("likes", () => {
  it("count once per person and can be taken back", async () => {
    await createUser();
    const jar = await signIn(app);
    const before = techhub.likes;
    const like = async (method: "put" | "delete") =>
      (await send(method, "/stores/techhub/like", jar).expect(200))
        .body as object;
    for (let i = 0; i < 2; i++) {
      expect(await like("put")).toEqual({
        data: { likes: before + 1, liked: true },
      });
    }
    const mine = await get("/me/store-likes", jar).expect(200);
    expect(mine.headers["cache-control"]).toBe("no-store");
    expect(mine.body).toEqual({
      data: [{ slug: "techhub", likes: before + 1 }],
    });
    for (let i = 0; i < 2; i++) {
      expect(await like("delete")).toEqual({
        data: { likes: before, liked: false },
      });
    }
    await send("put", "/stores/nobody/like", jar).expect(404);
  });

  it("stay right when sent at the same time", async () => {
    await createUser();
    const jar = await signIn(app);
    await Promise.all(
      Array.from({ length: 4 }, () =>
        send("put", "/stores/techhub/like", jar).expect(200),
      ),
    );
    const store = await Store.findOne({ slug: "techhub" }).lean();
    expect(store!.likes).toBe(techhub.likes + 1);
    expect(await StoreLike.countDocuments({ storeId: techhub._id })).toBe(
      techhub.likes + 1,
    );
  });

  it("need a session", async () => {
    await get("/me/store-likes").expect(401);
    await get("/stores/techhub/reviewable").expect(401);
    await request(app)
      .put("/api/v1/stores/techhub/like")
      .set("Origin", APP_ORIGIN)
      .expect(401);
  });
});

describe("reviews", () => {
  type Page = {
    data: PublicStoreReview[];
    meta: {
      nextCursor: string | null;
      total: number;
      stars: Record<string, number>;
    };
  };
  const page = async (slug: string, cursor = "") =>
    (
      await get(
        `/stores/${slug}/reviews${cursor && `?cursor=${cursor}`}`,
      ).expect(200)
    ).body as Page;

  it("lists all the approved ones of its buyers, page by page", async () => {
    const own = data.reviews.filter((r) => r.storeId?.equals(techhub._id));
    await Review.updateOne(
      { _id: own[0]!._id },
      { $set: { status: "hidden" } },
    );
    const seen: PublicStoreReview[] = [];
    let cursor: string | null = "";
    do {
      const { data: items, meta }: Page = await page("techhub", cursor);
      expect(meta.total).toBe(own.length - 1);
      expect(Object.values(meta.stars).reduce((a, b) => a + b)).toBe(
        meta.total,
      );
      seen.push(...items);
      cursor = meta.nextCursor;
    } while (cursor);
    expect(new Set(seen.map((r) => r.id)).size).toBe(own.length - 1);
    expect(seen.map((r) => r.createdAt)).toEqual(
      seen
        .map((r) => r.createdAt)
        .sort()
        .reverse(),
    );
    expect(seen[0]!.author).toMatch(/^\S+ \S\.$/);
    await get("/stores/techhub/reviews?cursor=x").expect(422);
  });

  it("shortens names", () => {
    expect(shortName("Omar Al Faris")).toBe("Omar F.");
    expect(shortName("Omar")).toBe("Omar");
  });

  it("offers what was delivered, and waits for an admin once written", async () => {
    const user = await createUser();
    const jar = await signIn(app);
    const reviewable = async () =>
      (
        (await get("/stores/techhub/reviewable", jar).expect(200)).body as {
          data: PublicReviewable[];
        }
      ).data;
    expect(await reviewable()).toEqual([]);

    const shipment = data.shipments.find((s) => s.storeId.equals(techhub._id))!;
    await Order.updateOne(
      { _id: shipment.orderId },
      { $set: { userId: user._id } },
    );
    const item = shipment.items[0]!;
    const productId = item.productId.toHexString();
    expect(await reviewable()).toMatchObject([{ productId, reviewed: false }]);

    const body = { rating: 4, title: "Good one", body: "Does what it says." };
    const path = `/products/${productId}/reviews/me`;
    await send("put", path, jar, { ...body, rating: 6 }).expect(422);
    await send("put", path, jar, { ...body, pros: ["x"] }).expect(422);
    const { total } = (await page("techhub")).meta;
    const res = await send("put", path, jar, {
      ...body,
      store: "techhub",
    }).expect(201);
    expect(res.body).toMatchObject({ data: { status: "pending" } });
    expect(await Review.findOne({ userId: user._id }).lean()).toMatchObject({
      isBuyer: true,
      storeId: techhub._id,
      variantLabel: item.variantLabel,
    });
    expect(await reviewable()).toMatchObject([{ productId, reviewed: true }]);
    expect((await page("techhub")).meta.total).toBe(total);
    await send("put", path, jar, { ...body, store: "techhub" }).expect(409);
  });

  it("not delivered yet is no buyer; an unknown product is 404", async () => {
    const user = await createUser();
    const jar = await signIn(app);
    const shipment = data.shipments[0]!;
    await Order.updateOne(
      { _id: shipment.orderId },
      { $set: { userId: user._id } },
    );
    await Shipment.updateOne(
      { _id: shipment._id },
      { $set: { status: "sending" } },
    );
    const body = { rating: 5, title: "Great", body: "Can't wait for it." };
    const id = shipment.items[0]!.productId.toHexString();
    await send("put", `/products/${id}/reviews/me`, jar, body).expect(201);
    const review = await Review.findOne({ userId: user._id }).lean();
    expect(review).toMatchObject({ isBuyer: false });
    expect(review!.storeId).toBeUndefined();
    const none = "0".repeat(24);
    await send("put", `/products/${none}/reviews/me`, jar, body).expect(404);
  });
});
