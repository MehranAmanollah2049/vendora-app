import mongoose from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { buildDemoData, insertDemoData } from "../../seed/demo.js";
import { createApp } from "../../src/app.js";
import { Offer } from "../../src/modules/catalog/offer.model.js";
import { recordPrices } from "../../src/modules/catalog/price-history.service.js";
import { PricePoint } from "../../src/modules/catalog/price-point.model.js";
import type { PublicProductCard } from "../../src/modules/catalog/product-card.types.js";
import type { PublicPriceHistory } from "../../src/modules/catalog/product-detail.types.js";
import { Product } from "../../src/modules/catalog/product.model.js";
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
const { variantId, productId } = data.offers.find(
  (o) => o.status === "active" && o.stock > 0,
)!;
const DAY = 24 * 60 * 60 * 1000;
const day = (ago: number) =>
  new Date(Date.now() - ago * DAY).toISOString().slice(0, 10);

const url = `/api/v1/products/${String(productId)}`;
const history = async (days?: number) => {
  const res = await request(app)
    .get(`${url}/price-history`)
    .query({ variantId: String(variantId), ...(days && { days }) })
    .expect(200);
  return (res.body as { data: PublicPriceHistory }).data.points;
};
const setPoints = async (points: [ago: number, minPrice: number][]) => {
  await PricePoint.deleteMany({ variantId });
  await PricePoint.insertMany(
    points.map(([ago, minPrice]) => ({
      variantId,
      productId,
      day: day(ago),
      minPrice,
      date: new Date(day(ago)),
    })),
  );
};
/** Every seller asks the same, without a sale. */
const setPrice = (price: number) =>
  Offer.updateMany(
    { variantId },
    { $set: { price }, $unset: { salePrice: 1 } },
  );

beforeEach(() => insertDemoData(mongoose.connection.db!, data));

describe("GET /products/:id/price-history", () => {
  it("loads the seed: each range's days, ending at today's price", async () => {
    await setPrice(4321);
    const counts = [];
    for (const days of [30, 90, 180]) {
      const points = await history(days);
      expect(points[0]!.day >= day(days)).toBe(true);
      expect(points.at(-1)).toEqual({ day: day(0), price: 4321 });
      expect(points.map((p) => p.day)).toEqual(
        [...new Set(points.map((p) => p.day))].sort(),
      );
      counts.push(points.length);
    }
    expect(counts[0]).toBeLessThan(counts[1]!);
    expect(counts[1]).toBeLessThan(counts[2]!);
    expect(await history()).toEqual(await history(90));
  });

  it("starts with the price the range began at", async () => {
    await setPrice(700);
    await setPoints([
      [60, 1000],
      [45, 900],
      [10, 800],
    ]);
    expect(await history(30)).toEqual([
      { day: day(30), price: 900 },
      { day: day(10), price: 800 },
      { day: day(0), price: 700 },
    ]);
    // Nothing is known before the first one.
    expect((await history(90))[0]).toEqual({ day: day(60), price: 1000 });
  });

  it("shows today's price now, and none when sold out", async () => {
    await setPrice(700);
    await setPoints([
      [5, 900],
      [0, 600],
    ]);
    expect((await history(30)).at(-1)!.price).toBe(700);
    await setPoints([[5, 900]]);
    await Offer.updateMany({ variantId }, { $set: { stock: 0 } });
    expect(await history(30)).toEqual([{ day: day(5), price: 900 }]);
  });

  it("refuses other ranges, ids and another product's variant", async () => {
    const ask = (path: string, query: object) =>
      request(app).get(`/api/v1/products/${path}/price-history`).query(query);
    const own = { variantId: String(variantId) };
    await ask(String(productId), { ...own, days: 31 }).expect(422);
    await ask(String(productId), {}).expect(422);
    await ask("phone", own).expect(422);
    const other = data.products.find((p) => !p._id.equals(productId))!;
    await ask(String(other._id), own).expect(404);
    await Product.updateOne(
      { _id: productId },
      { $set: { status: "pending" } },
    );
    await ask(String(productId), own).expect(404);
  });
});

describe("recordPrices", () => {
  it("keeps the day's lowest, also when asked at once", async () => {
    await setPoints([]);
    for (const price of [900, 700, 800]) {
      await setPrice(price);
      await Promise.all([recordPrices(productId), recordPrices(productId)]);
    }
    const points = await PricePoint.find({ variantId }).lean();
    expect(points).toHaveLength(1);
    expect(points[0]).toMatchObject({
      day: day(0),
      minPrice: 700,
      date: new Date(day(0)),
    });
    expect(points[0]!.productId).toEqual(productId);
  });
});

describe("POST /products/:id/views", () => {
  const view = (path = url) =>
    request(app).post(`${path}/views`).set("Origin", APP_ORIGIN);
  const views = async () =>
    (await Product.findById(productId))!.stats.viewCount;

  it("counts one an hour per visitor, and keeps today's prices", async () => {
    await setPoints([]);
    const before = await views();
    await view().expect(204);
    await view().expect(204);
    expect(await views()).toBe(before + 1);
    expect(await PricePoint.countDocuments({ variantId })).toBe(1);
  });

  it("needs an approved product and our own site", async () => {
    await view("/api/v1/products/0123456789abcdef01234567").expect(404);
    await view("/api/v1/products/phone").expect(422);
    await request(app).post(`${url}/views`).expect(403);
  });
});

describe("GET /products/:id/similar", () => {
  const inStock = data.products.filter((p) => p.stats.inStock);
  const similar = async (id: unknown) => {
    const res = await request(app)
      .get(`/api/v1/products/${String(id)}/similar`)
      .expect(200);
    expect(res.headers["cache-control"]).toContain("public");
    return (res.body as { data: PublicProductCard[] }).data.map((c) =>
      data.products.find((p) => String(p._id) === c.id)!,
    );
  };
  const others = (p: (typeof inStock)[number]) =>
    inStock.filter((x) => x.categoryId.equals(p.categoryId) && x !== p);

  it("lists others of its category in stock, best sellers first", async () => {
    const product = inStock.find((p) => others(p).length > 5)!;
    expect((await similar(product._id)).map((p) => p.stats.salesCount)).toEqual(
      others(product)
        .map((p) => p.stats.salesCount)
        .sort((a, b) => b - a)
        .slice(0, 5),
    );
    await request(app)
      .get("/api/v1/products/0123456789abcdef01234567/similar")
      .expect(404);
  });

  it("fills a small category's row from the ones beside it", async () => {
    const product = inStock.find((p) => others(p).length < 5)!;
    const own = others(product).length;
    const found = await similar(product._id);
    expect(found).toHaveLength(5);
    const parentOf = (p: (typeof found)[number]) =>
      String(data.categories.find((c) => c._id.equals(p.categoryId))!.parentId);
    found.forEach((p, i) => {
      expect(p.categoryId.equals(product.categoryId)).toBe(i < own);
      expect(parentOf(p)).toBe(parentOf(product));
    });
  });
});
