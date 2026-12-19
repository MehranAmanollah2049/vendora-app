import mongoose from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { buildDemoData, insertDemoData } from "../../seed/demo.js";
import { createApp } from "../../src/app.js";
import { settleAfterResponse } from "../../src/lib/after-response.js";
import { SearchTerm } from "../../src/modules/search/search-term.model.js";
import type {
  PublicSuggestions,
  PublicTrending,
} from "../../src/modules/search/search.types.js";
import { useTestDb } from "../helpers/db.js";

useTestDb();
const app = createApp();

const data = buildDemoData({
  now: new Date(),
  adminEmail: "admin@admin.com",
  adminPasswordHash: "unused",
  demoPasswordHash: "unused",
});

const get = (path: string, query: object = {}, locale = "en") =>
  request(app)
    .get(`/api/v1${path}`)
    .query(query)
    .set("Accept-Language", locale);
const suggest = async (q: string, locale?: string) => {
  const res = await get("/search/suggest", { q }, locale).expect(200);
  return (res.body as { data: PublicSuggestions }).data;
};
const trending = async (locale?: string) => {
  const res = await get("/search/trending", {}, locale).expect(200);
  return (res.body as { data: PublicTrending }).data;
};
const results = async (query: object) => {
  const res = await get("/products", query).expect(200);
  await settleAfterResponse();
  return res.body as { data: { id: string }[]; meta: { total: number } };
};

beforeEach(() => insertDemoData(mongoose.connection.db!, data));

describe("GET /search/suggest", () => {
  it("suggests the first results, their categories and the brand", async () => {
    const found = await suggest("samsung");
    const { data: list, meta } = await results({ q: "samsung" });
    expect(found.products.map((p) => p.id)).toEqual(
      list.slice(0, 4).map((p) => p.id),
    );
    expect(found.categories).toHaveLength(3);
    for (const { slug, name, parent } of found.categories) {
      const category = data.categories.find((c) => c.slug === slug)!;
      const above = data.categories.find((c) =>
        c._id.equals(category.parentId ?? ""),
      );
      expect([name, parent]).toEqual([category.name.en, above?.name.en]);
      const inside = await results({ q: "samsung", category: slug });
      expect(inside.meta.total).toBeGreaterThan(0);
    }
    expect(found.brands).toEqual([
      { slug: "samsung", name: "Samsung", productCount: meta.total },
    ]);
  });

  it("puts the category of that name first", async () => {
    const { categories, brands } = await suggest("headphones");
    expect(categories[0]!.slug).toBe("headphones");
    expect(brands).toEqual([]);
  });

  it("finds the same in every language, with any keyboard", async () => {
    const brand = data.brands.find((b) => b.slug === "apple")!;
    const en = await suggest("apple");
    const typed = brand.name.fa!.replaceAll("ی", "ي").replaceAll("ک", "ك");
    const fa = await suggest(typed, "fa");
    expect(fa.products.map((p) => p.id)).toEqual(en.products.map((p) => p.id));
    expect(fa.brands[0]!.name).toBe(brand.name.fa);
    expect((await suggest("۱۸ iphone")).products.length).toBeGreaterThan(0);
  });

  it("has nothing for no match, and refuses a bad query", async () => {
    const nothing = { products: [], categories: [], brands: [] };
    expect(await suggest("xqzv")).toEqual(nothing);
    expect(await suggest(".*")).toEqual(nothing);
    for (const query of [{}, { q: " a " }, { q: "x".repeat(101) }]) {
      await get("/search/suggest", query).expect(422);
    }
  });
});

describe("GET /search/trending", () => {
  it("has the seeded terms, each finding something, and the banner", async () => {
    const { terms, banner } = await trending("fa");
    expect(terms).toEqual(data.searchTerms.map((t) => t.term));
    for (const q of terms) {
      expect((await results({ q })).meta.total).toBeGreaterThan(0);
    }
    const promo = data.banners.find((b) => b.placement === "search")!;
    expect(banner).toMatchObject({ title: promo.title.fa, link: promo.link });
  });

  it("counts searches that find something, once each", async () => {
    await SearchTerm.deleteMany();
    await results({ q: " Nike " });
    await results({ q: "nike", sort: "relevance", facets: "1" });
    await results({ q: "apple" });
    // Not searches of their own.
    await results({ q: "apple", sort: "newest" });
    await results({ q: "apple", in_stock: "1" });
    await results({ q: "xqzv" });
    await results({});
    expect((await trending()).terms).toEqual(["nike", "apple"]);
    expect((await SearchTerm.findOne({ term: "nike" }))!.count).toBe(2);
    expect((await SearchTerm.findOne({ term: "apple" }))!.count).toBe(1);
  });
});
