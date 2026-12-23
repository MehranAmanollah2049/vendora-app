import mongoose from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { buildDemoData, insertDemoData } from "../../seed/demo.js";
import { createApp } from "../../src/app.js";
import { Brand } from "../../src/modules/catalog/brand.model.js";
import { Category } from "../../src/modules/catalog/category.model.js";
import type {
  PublicCategory,
  PublicTopCategory,
} from "../../src/modules/catalog/category.types.js";
import { useTestDb } from "../helpers/db.js";

useTestDb();
const app = createApp();

const data = buildDemoData({
  now: new Date(),
  adminEmail: "admin@admin.com",
  adminPasswordHash: "admin-hash",
  demoPasswordHash: "demo-hash",
});

const tree = async (locale = "en") => {
  const res = await request(app)
    .get("/api/v1/categories")
    .set("Accept-Language", locale)
    .expect(200);
  return (res.body as { data: PublicTopCategory[] }).data;
};
const flat = (nodes: PublicCategory[]): PublicCategory[] =>
  nodes.flatMap((n) => [n, ...flat(n.children)]);

describe("GET /categories", () => {
  beforeEach(() =>
    insertDemoData(mongoose.connection.db!, data, { priceHistory: false }),
  );

  it("serves every seeded category to a guest, in menu order", async () => {
    const top = await tree();
    expect(top.map((c) => c.shortName)).toEqual([
      "Electronics",
      "Fashion",
      "Home",
      "Beauty",
      "Sports",
      "Books",
      "Toys & Games",
    ]);
    expect(
      flat(top)
        .map((c) => c.slug)
        .sort(),
    ).toEqual(data.categories.map((c) => c.slug).sort());
    const phones = top[0]!.children[0]!;
    expect(phones).toMatchObject({
      name: "Cell Phones & Accessories",
      shortName: "Phones",
      icon: "SmartPhone01Icon",
    });
    expect(phones.children.map((c) => c.slug)).toEqual([
      "cell-phones",
      "cases-covers",
      "chargers-cables",
    ]);
  });

  it("answers in the page's language, cached per language", async () => {
    const res = await request(app)
      .get("/api/v1/categories")
      .set("Accept-Language", "fa")
      .expect(200);
    const [first] = (res.body as { data: PublicTopCategory[] }).data;
    expect(first!.name).toBe("الکترونیک");
    expect(first!.brands.map((b) => b.name)).toContain("اپل");
    expect(res.headers["cache-control"]).toContain("s-maxage=60");
    expect(res.headers.vary).toContain("Accept-Language");
  });

  it("counts live products, and names the brands that have them", async () => {
    const live = new Set(
      data.offers
        .filter((o) => o.status === "active")
        .map((o) => String(o.productId)),
    );
    const top = await tree();
    expect(top.reduce((sum, c) => sum + c.productCount, 0)).toBe(live.size);
    for (const c of top) {
      expect(c.productCount).toBe(
        c.children.reduce((sum, child) => sum + child.productCount, 0),
      );
      expect(c.brands.length).toBeLessThanOrEqual(8);
    }
    const electronics = top[0]!;
    const doc = data.categories.find((c) => c.slug === "electronics")!;
    const leaves = new Set(
      data.categories
        .filter((c) => c.ancestors.some((a) => a.equals(doc._id)))
        .map((c) => String(c._id)),
    );
    const here = data.products.filter((p) => leaves.has(String(p.categoryId)));
    expect(electronics.maxDiscount).toBe(
      Math.max(...here.map((p) => p.stats.maxDiscountPct)),
    );

    await mongoose.connection.db!.collection("offers").deleteMany({});
    expect((await tree())[0]).toMatchObject({
      productCount: 0,
      maxDiscount: 0,
      brands: [],
    });
  });

  it("shows a category's own photo, or its newest product's", async () => {
    const photoOf = async (slug: string) =>
      flat(await tree()).find((c) => c.slug === slug)!.image;
    const doc = data.categories.find((c) => c.slug === "laptops")!;
    const laptops = data.products
      .filter(
        (p) =>
          p.categoryId.equals(doc._id) &&
          data.offers.some(
            (o) => o.status === "active" && o.productId.equals(p._id),
          ),
      )
      .sort(
        (a, b) =>
          b.createdAt.getTime() - a.createdAt.getTime() ||
          String(a._id).localeCompare(String(b._id)),
      );
    expect(await photoOf("laptops")).toBe(doc.image);

    await Category.updateOne({ slug: "laptops" }, { $unset: { image: 1 } });
    expect(await photoOf("laptops")).toBe(laptops[0]!.images[0]!.url);

    const products = mongoose.connection.db!.collection("products");
    await products.updateOne(
      { _id: laptops[0]!._id },
      { $set: { images: [] } },
    );
    expect(await photoOf("laptops")).toBe(laptops[1]!.images[0]!.url);
    await products.updateMany({}, { $set: { images: [] } });
    expect(await photoOf("laptops")).toBeNull();
  });

  it("hides a switched-off category and all below it", async () => {
    await Category.updateOne(
      { slug: "cell-phones-accessories" },
      { isActive: false },
    );
    const slugs = flat(await tree()).map((c) => c.slug);
    expect(slugs).toContain("laptops");
    expect(slugs).not.toContain("cell-phones-accessories");
    expect(slugs).not.toContain("cell-phones");
  });

  it("falls back to English", async () => {
    await Category.updateOne({ slug: "books" }, { $unset: { "name.fa": 1 } });
    expect((await tree("fa")).find((c) => c.slug === "books")!.name).toBe(
      "Books",
    );
  });
});

it("an empty catalog is an empty list", async () => {
  expect(await tree()).toEqual([]);
});

it("seeded categories and brands validate through their models", async () => {
  await Promise.all([
    ...data.categories.map((c) => new Category(c).validate()),
    ...data.brands.map((b) => new Brand(b).validate()),
  ]);
});
