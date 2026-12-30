import { rm } from "node:fs/promises";

import mongoose from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { effectivePrice } from "../../seed/data/offers.js";
import { buildDemoData, insertDemoData } from "../../seed/demo.js";
import { createApp } from "../../src/app.js";
import { getEnv } from "../../src/config/env.js";
import { storage } from "../../src/lib/drivers/storage.js";
import type { PublicHome } from "../../src/modules/home/home.types.js";
import { useTestDb } from "../helpers/db.js";

useTestDb();
const app = createApp();

const now = new Date();
const DAY = 24 * 60 * 60 * 1000;
const data = buildDemoData({
  now,
  adminEmail: "admin@admin.com",
  adminPasswordHash: "admin-hash",
  demoPasswordHash: "demo-hash",
});

const home = async (locale = "en") => {
  const res = await request(app)
    .get("/api/v1/home")
    .set("Accept-Language", locale)
    .expect(200);
  return (res.body as { data: PublicHome }).data;
};
const offers = () => mongoose.connection.db!.collection("offers");

describe("GET /home", () => {
  beforeEach(() =>
    insertDemoData(mongoose.connection.db!, data, { priceHistory: false }),
  );

  it("serves the hero slides in order, in the page's language", async () => {
    const res = await request(app)
      .get("/api/v1/home")
      .set("Accept-Language", "fa")
      .expect(200);
    const { banners } = (res.body as { data: PublicHome }).data;
    expect(banners.map((b) => b.title)).toEqual(
      data.banners.filter((b) => b.placement === "home").map((b) => b.title.fa),
    );
    expect(banners[0]!.link).toMatch(/^\/p\/[0-9a-f]{24}\/apple-iphone/);
    expect(res.headers["cache-control"]).toContain("s-maxage=60");
    expect(res.headers.vary).toContain("Accept-Language");
  });

  it("shows the main categories, and departments of 4 tiles", async () => {
    const { categories, departments } = await home();
    expect(categories.map((c) => c.name)).toEqual([
      "Mobile",
      "Laptop",
      "Digital",
      "Appliances",
      "Home",
      "Beauty",
      "Fashion",
      "Gold & Silver",
    ]);
    expect(categories.every((c) => c.image && c.productCount > 0)).toBe(true);

    expect(departments.map((d) => d.name)).toEqual([
      "Mobile",
      "Laptop",
      "Digital",
      "Appliances",
      "Home",
      "Beauty",
      "Fashion",
      "Gold & Silver",
    ]);
    for (const d of departments) {
      expect(d.tiles).toHaveLength(4);
      expect(new Set(d.tiles.map((t) => t.name)).size).toBe(4);
      expect(new Set(d.tiles.map((t) => t.image)).size).toBe(4);
    }
    // Three subcategories: the last tile is the department itself.
    expect(departments[5]!.tiles[3]!.slug).toBe("beauty-personal-care");
  });

  it("lists running deals that end within 24 hours, biggest first", async () => {
    const { deals } = await home();
    expect(deals).toHaveLength(8);
    expect(new Set(deals.map((d) => d.id)).size).toBe(8);
    const discounts = deals.map((d) => d.discountPct);
    expect(discounts).toEqual([...discounts].sort((a, b) => b - a));
    for (const d of deals) {
      const left = Date.parse(d.saleEndsAt) - now.getTime();
      expect(left).toBeGreaterThan(0);
      expect(left).toBeLessThanOrEqual(DAY + 60_000);
      const offer = data.offers.find(
        (o) =>
          String(o.productId) === d.id &&
          o.status === "active" &&
          o.stock === d.stock &&
          o.price === d.oldPrice &&
          effectivePrice(o, now) === d.price,
      );
      expect(offer).toBeDefined();
      expect(d.stock).toBeGreaterThan(0);
      expect(d.colors.options.length).toBeLessThanOrEqual(4);
    }
  });

  it("says when the first of all the deals ends, as the deals page", async () => {
    const { deals, dealsEndAt } = await home();
    const res = await request(app).get("/api/v1/deals").expect(200);
    const { meta } = res.body as {
      meta: { deals: { nextEndsAt: string } };
    };
    expect(dealsEndAt).toBe(meta.deals.nextEndsAt);
    for (const d of deals) expect(d.saleEndsAt >= dealsEndAt!).toBe(true);
  });

  it("says how much of a sale is gone, 0% included", async () => {
    await offers().updateMany({}, { $set: { stock: 25, saleSold: 75 } });
    expect((await home()).deals.map((d) => d.soldPct)).toEqual(
      Array(8).fill(75),
    );
    await offers().updateMany({}, { $unset: { saleSold: 1 } });
    expect((await home()).deals.map((d) => d.soldPct)).toEqual(
      Array(8).fill(0),
    );
  });

  it("drops deals that ended, start later, end late, paused or sold out", async () => {
    const onSale = { saleEndsAt: { $exists: true } };
    for (const change of [
      { saleEndsAt: new Date(Date.now() - 1000) },
      { saleStartsAt: new Date(Date.now() + DAY) },
      { saleEndsAt: new Date(Date.now() + 2 * DAY) },
      { status: "paused" },
      { stock: 0 },
    ]) {
      await offers().deleteMany({});
      await offers().insertMany(data.offers);
      expect((await home()).deals.length).toBeGreaterThan(0);
      await offers().updateMany(onSale, {
        $set: { ...change, saleRepeats: false },
      });
      expect(await home()).toMatchObject({ deals: [], dealsEndAt: null });
    }
  });

  it("shows only the colors in stock", async () => {
    const deal = (await home()).deals.find((d) => d.colors.options.length > 1)!;
    const productId = new mongoose.Types.ObjectId(deal.id);
    const kept = data.offers.find(
      (o) => o.productId.equals(productId) && o.salePrice === deal.price,
    )!;
    await offers().updateMany(
      { productId, variantId: { $ne: kept.variantId } },
      { $set: { stock: 0 } },
    );
    const after = (await home()).deals.find((d) => d.id === deal.id)!;
    expect(after.colors).toMatchObject({ options: [{}], more: 0 });
    expect(after.colors.options).toHaveLength(1);
  });

  it("ranks the most sold products, for the shop and 4 categories", async () => {
    const { bestSellers } = await home();
    expect(bestSellers.map((b) => b.category?.name)).toEqual([
      undefined,
      "Mobile",
      "Laptop",
      "Digital",
      "Appliances",
    ]);
    const byId = new Map(data.products.map((p) => [String(p._id), p]));
    for (const { products } of bestSellers) {
      expect(products).toHaveLength(5);
      const sales = products.map((p) => byId.get(p.id)!.stats.salesCount);
      expect(sales).toEqual([...sales].sort((a, b) => b - a));
      // The buy box: the lowest price in stock now.
      for (const p of products) {
        expect(p.stock).toBeGreaterThan(0);
        expect(p.price).toBe(byId.get(p.id)!.stats.minPrice);
      }
    }
    const top = data.products
      .filter((p) => p.stats.inStock)
      .sort((a, b) => b.stats.salesCount - a.stats.salesCount);
    expect(bestSellers[0]!.products[0]!.id).toBe(String(top[0]!._id));
  });

  it("breaks a price tie by store rating, then for Vendora", async () => {
    const id = (await home()).bestSellers[0]!.products[0]!.id;
    const productId = new mongoose.Types.ObjectId(id);
    const stores = mongoose.connection.db!.collection("stores");
    const [vendora, other] = [
      data.stores.find((s) => s.isPlatform)!,
      data.stores.find((s) => !s.isPlatform)!,
    ];
    const offer = data.offers.find((o) => o.productId.equals(productId))!;
    await offers().deleteMany({ productId });
    await offers().insertMany(
      [other, vendora].map((s, i) => ({
        ...offer,
        _id: new mongoose.Types.ObjectId(),
        storeId: s._id,
        status: "active",
        salePrice: 0,
        price: 1000,
        stock: i + 1,
      })),
    );
    const stockShown = async () =>
      (await home()).bestSellers[0]!.products[0]!.stock;
    await stores.updateMany({}, { $set: { "rating.avg": 4 } });
    expect(await stockShown()).toBe(2);
    await stores.updateOne({ _id: other._id }, { $set: { "rating.avg": 5 } });
    expect(await stockShown()).toBe(1);
  });

  it("names the featured brands that sell something, in order", async () => {
    const { brands } = await home("fa");
    expect(brands).toHaveLength(16);
    expect(brands[0]).toEqual({
      slug: "apple",
      name: "اپل",
      logo: expect.stringMatching(/^\/api\/v1\/uploads\/.+\.webp$/),
    });

    const apple = data.brands.find((b) => b.slug === "apple")!;
    await mongoose.connection
      .db!.collection("products")
      .updateMany({ brandId: apple._id }, { $set: { "stats.inStock": false } });
    expect((await home()).brands[0]!.slug).toBe("samsung");
  });

  it("lists the active stores by sales, in the page's language", async () => {
    const { stores } = await home("fa");
    expect(stores).toHaveLength(7);
    const sales = stores.map((s) => s.salesCount);
    expect(sales).toEqual([...sales].sort((a, b) => b - a));
    expect(stores.find((s) => s.slug === "gadget-corner")).toMatchObject({
      name: "Gadget Corner",
      isPlatform: false,
      city: "اربیل",
      country: "عراق",
    });

    // A country that isn't a code must not take the page down.
    await mongoose.connection
      .db!.collection("stores")
      .updateMany({}, { $set: { "address.country": "Iraq" } });
    expect((await home("fa")).stores[0]!.country).toBe("Iraq");

    const first = stores[0]!.slug;
    await mongoose.connection
      .db!.collection("stores")
      .updateOne({ slug: first }, { $set: { status: "suspended" } });
    expect((await home()).stores.map((s) => s.slug)).not.toContain(first);
  });

  it("tells when shipping is free, or that it never is", async () => {
    expect((await home()).freeShippingOver).toBe(100_000);
    await mongoose.connection
      .db!.collection("settings")
      .updateOne({}, { $set: { freeShippingOver: null } });
    expect((await home()).freeShippingOver).toBeNull();
  });
});

it("an empty database is an empty page, not an error", async () => {
  expect(await home()).toEqual({
    banners: [],
    categories: [],
    departments: [],
    deals: [],
    dealsEndAt: null,
    brands: [],
    bestSellers: [],
    stores: [],
    freeShippingOver: null,
  });
});

it("serves stored images, and nothing else", async () => {
  const key = "0f0e0d0c-0b0a-4909-8807-060504030201.webp";
  await storage().put(key, Buffer.from("image"), "image/webp");
  try {
    const res = await request(app).get(`/api/v1/uploads/${key}`).expect(200);
    expect(res.headers["content-type"]).toContain("image/webp");
    expect(res.headers["cache-control"]).toContain("immutable");
    await request(app)
      .get(`/api/v1/uploads/${key.replace("0f", "1f")}`)
      .expect(404);
    await request(app)
      .get("/api/v1/uploads/..%2F..%2Fpackage.json")
      .expect(404);
  } finally {
    await rm(getEnv().UPLOAD_DIR, { recursive: true, force: true });
  }
});
