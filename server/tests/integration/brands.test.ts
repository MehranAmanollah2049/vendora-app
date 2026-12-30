import mongoose from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { buildDemoData, insertDemoData } from "../../seed/demo.js";
import { createApp } from "../../src/app.js";
import { Brand } from "../../src/modules/catalog/brand.model.js";
import type {
  PublicBrandDetail,
  PublicBrandIndex,
} from "../../src/modules/catalog/brand.types.js";
import { useTestDb } from "../helpers/db.js";

useTestDb();
const app = createApp();

const data = buildDemoData({
  now: new Date(),
  adminEmail: "admin@admin.com",
  adminPasswordHash: "admin-hash",
  demoPasswordHash: "demo-hash",
});

const get = async <T>(path: string, locale = "en", status = 200) => {
  const res = await request(app)
    .get(`/api/v1${path}`)
    .set("Accept-Language", locale)
    .expect(status);
  return res.body as T;
};
const index = async (locale?: string) =>
  (await get<{ data: PublicBrandIndex }>("/brands", locale)).data;
const detail = async (slug: string, locale?: string) =>
  (await get<{ data: PublicBrandDetail }>(`/brands/${slug}`, locale)).data;
/** What the list itself finds. */
const total = async (query: string) =>
  (await get<{ meta: { total: number } }>(`/products?${query}`)).meta.total;

const apple = data.brands.find((b) => b.slug === "apple")!;
const collection = (name: string) => mongoose.connection.db!.collection(name);

beforeEach(() =>
  insertDemoData(mongoose.connection.db!, data, { priceHistory: false }),
);

describe("GET /brands", () => {
  it("lists the brands we sell from A to Z, with their letter", async () => {
    const { brands, top } = await index();
    const names = brands.map((b) => b.name);
    expect(names).toEqual([...names].sort(new Intl.Collator("en").compare));
    expect(brands.find((b) => b.slug === "simplehuman")!.letter).toBe("S");
    expect(top).toHaveLength(8);
    expect(names).toContain("Apple");
    for (const slug of top) {
      expect(brands.some((b) => b.slug === slug)).toBe(true);
    }
  });

  it("puts آ, أ and ا under one letter, and keeps the Kurdish ئ", async () => {
    const letter = async (locale: string, slug: string) =>
      (await index(locale)).brands.find((b) => b.slug === slug)!.letter;
    expect(await letter("fa", "allbirds")).toBe("ا");
    expect(await letter("ar", "olay")).toBe("ا");
    expect(await letter("ckb", "apple")).toBe("ئ");
  });

  it("leaves out brands without a live product and inactive ones", async () => {
    const own = data.products.filter((p) => p.brandId?.equals(apple._id));
    await collection("offers").updateMany(
      { productId: { $in: own.map((p) => p._id) } },
      { $set: { status: "paused" } },
    );
    await Brand.updateOne({ slug: "nike" }, { isActive: false });
    const { brands, top } = await index();
    const slugs = brands.map((b) => b.slug);
    expect(slugs).not.toContain("apple");
    expect(slugs).not.toContain("nike");
    expect(top).not.toContain("apple");
    await get("/brands/apple", "en", 404);
    await get("/brands/nike", "en", 404);
  });
});

describe("GET /brands/:slug", () => {
  it("counts what the product list shows", async () => {
    const brand = await detail("apple");
    expect(brand.productCount).toBe(await total("brand=apple"));
    expect(brand.dealCount).toBe(await total("brand=apple&discount_min=1"));
    expect(brand.hasDeals).toBe(brand.dealCount > 0);
    for (const { slug, productCount } of brand.categories) {
      expect(productCount).toBe(await total(`brand=apple&category=${slug}`));
    }
    const own = new Set(
      data.products
        .filter((p) => p.brandId?.equals(apple._id))
        .map((p) => String(p._id)),
    );
    const stores = data.offers
      .filter((o) => o.status === "active" && own.has(String(o.productId)))
      .map((o) => String(o.storeId));
    expect(brand.storeCount).toBe(new Set(stores).size);
    expect(brand.logo).toBe(apple.logo);
    // Each category shows the photo of the brand's best seller there.
    for (const { slug, image } of brand.categories) {
      const category = data.categories.find((c) => c.slug === slug)!;
      const best = data.products
        .filter(
          (p) =>
            p.brandId?.equals(apple._id) &&
            p.categoryId.equals(category._id) &&
            own.has(String(p._id)),
        )
        .sort((a, b) => b.stats.salesCount - a.stats.salesCount)[0]!;
      expect(image).toBe(best.images[0]!.url);
    }
    expect(brand.departments).toEqual([
      { slug: "mobile", name: "Mobile" },
      { slug: "digital", name: "Digital" },
      { slug: "laptop", name: "Laptop" },
    ]);
  });

  it("weighs the rating by its count, in the page's language", async () => {
    const products = collection("products");
    const [first, second, ...rest] = data.products.filter((p) =>
      p.brandId?.equals(apple._id),
    );
    const rate = (ids: mongoose.Types.ObjectId[], avg: number, count: number) =>
      products.updateMany(
        { _id: { $in: ids } },
        { $set: { "stats.ratingAvg": avg, "stats.ratingCount": count } },
      );
    await rate([first!._id], 5, 3);
    await rate([second!._id], 1, 1);
    await rate(
      rest.map((p) => p._id),
      0,
      0,
    );
    const brand = await detail("apple", "fa");
    expect(brand.rating).toEqual({ avg: 4, count: 4 });
    expect(brand.name).toBe("اپل");
    expect(brand.description).toBe(apple.description.fa);
  });

  it("is 404 for a brand nobody knows", async () => {
    await get("/brands/nobody", "en", 404);
  });
});
