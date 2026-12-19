import mongoose from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { effectivePrice } from "../../seed/data/offers.js";
import { buildDemoData, insertDemoData } from "../../seed/demo.js";
import { createApp } from "../../src/app.js";
import type { PublicProductCard } from "../../src/modules/catalog/product-card.types.js";
import { PRODUCT_SORTS } from "../../src/modules/catalog/product-list.schemas.js";
import { useTestDb } from "../helpers/db.js";

useTestDb();
const app = createApp();

const now = new Date();
const data = buildDemoData({
  now,
  adminEmail: "admin@admin.com",
  adminPasswordHash: "admin-hash",
  demoPasswordHash: "demo-hash",
});
const sold = new Set(
  data.offers
    .filter((o) => o.status === "active")
    .map((o) => String(o.productId)),
);
const onOffer = data.products.filter((p) => sold.has(String(p._id)));
const byId = new Map(data.products.map((p) => [String(p._id), p]));

type Page = {
  data: PublicProductCard[];
  meta: { nextCursor: string | null; total: number };
};
const list = async (query: Record<string, string> = {}, locale = "en") => {
  const res = await request(app)
    .get("/api/v1/products")
    .query(query)
    .set("Accept-Language", locale)
    .expect(200);
  return res.body as Page;
};
/** Every page, the way scrolling loads them. */
const all = async (query: Record<string, string> = {}) => {
  const cards: PublicProductCard[] = [];
  let cursor: string | null = null;
  do {
    const page: Page = await list({ ...query, ...(cursor && { cursor }) });
    expect(page.data.length).toBeLessThanOrEqual(24);
    cards.push(...page.data);
    cursor = page.meta.nextCursor;
  } while (cursor);
  return cards;
};
const collection = (name: string) => mongoose.connection.db!.collection(name);

describe("GET /products", () => {
  beforeEach(() => insertDemoData(mongoose.connection.db!, data));

  it("serves 24 at a time with the total, in the page's language", async () => {
    const res = await request(app)
      .get("/api/v1/products")
      .set("Accept-Language", "fa")
      .expect(200);
    const { data: cards, meta } = res.body as Page;
    expect(cards).toHaveLength(24);
    expect(meta.total).toBe(onOffer.length);
    expect(cards[0]!.title).toBe(byId.get(cards[0]!.id)!.title.fa);
    expect(res.headers["cache-control"]).toContain("s-maxage=60");
    expect(res.headers.vary).toContain("Accept-Language");
  });

  it.each(PRODUCT_SORTS)(
    "pages through %s in order, each product once, sold out last",
    async (sort) => {
      const cards = await all({ sort });
      expect(cards).toHaveLength(onOffer.length);
      expect(new Set(cards.map((c) => c.id)).size).toBe(onOffer.length);

      const left = cards.map((c) => c.stock > 0);
      expect(left).toEqual([...left].sort((a, b) => Number(b) - Number(a)));

      const stats = (c: PublicProductCard) => byId.get(c.id)!.stats;
      const value = {
        relevance: (c: PublicProductCard) => -stats(c).salesCount,
        "best-selling": (c: PublicProductCard) => -stats(c).salesCount,
        newest: (c: PublicProductCard) => -byId.get(c.id)!.createdAt.getTime(),
        "most-viewed": (c: PublicProductCard) => -stats(c).viewCount,
        "top-rated": (c: PublicProductCard) => -stats(c).ratingAvg,
        "lowest-price": (c: PublicProductCard) => c.price,
        "highest-price": (c: PublicProductCard) => -c.price,
        "biggest-discount": (c: PublicProductCard) => -c.discountPct,
      }[sort];
      const values = cards.filter((c) => c.stock > 0).map(value);
      expect(values).toEqual([...values].sort((a, b) => a - b));
    },
  );

  it("sorts by the price now, whatever the cached stats say", async () => {
    const offer = data.offers.find(
      (o) => o.status === "active" && o.stock > 0 && !o.salePrice,
    )!;
    await collection("offers").updateOne(
      { _id: offer._id },
      {
        $set: {
          salePrice: 1,
          saleStartsAt: new Date(Date.now() - 1000),
          saleEndsAt: new Date(Date.now() + 60_000),
        },
      },
    );
    const first = async () =>
      (await list({ sort: "lowest-price" })).data[0]!.price;
    expect(await first()).toBe(1);
    await collection("offers").updateOne(
      { _id: offer._id },
      { $set: { saleEndsAt: new Date(Date.now() - 500) } },
    );
    const live = data.offers.filter((o) => o.status === "active" && o.stock);
    expect(await first()).toBe(
      Math.min(...live.map((o) => effectivePrice(o, now))),
    );
  });

  it("leaves out products that aren't approved or that nobody sells", async () => {
    const [hidden, unsold] = onOffer;
    await collection("products").updateOne(
      { _id: hidden!._id },
      { $set: { status: "hidden" } },
    );
    await collection("offers").updateMany(
      { productId: unsold!._id },
      { $set: { status: "paused" } },
    );
    const { total } = (await list()).meta;
    expect(total).toBe(onOffer.length - 2);
    const ids = (await all()).map((c) => c.id);
    expect(ids).not.toContain(String(hidden!._id));
    expect(ids).not.toContain(String(unsold!._id));
  });

  it("narrows to a category with everything below it, and to a brand", async () => {
    const electronics = data.categories.find((c) => c.slug === "electronics")!;
    const below = data.categories.filter((c) =>
      c.ancestors.some((a) => a.equals(electronics._id)),
    );
    const apple = data.brands.find((b) => b.slug === "apple")!;
    const inside = onOffer.filter((p) =>
      below.some((c) => c._id.equals(p.categoryId)),
    );
    expect((await list({ category: "electronics" })).meta.total).toBe(
      inside.length,
    );
    const cards = await all({ category: "electronics", brand: "apple" });
    expect(cards).toHaveLength(
      inside.filter((p) => p.brandId.equals(apple._id)).length,
    );
    expect(cards.every((c) => c.brand?.slug === "apple")).toBe(true);

    expect(await list({ category: "nothing-here" })).toEqual({
      data: [],
      meta: { nextCursor: null, total: 0 },
    });
    expect((await list({ brand: "nobody" })).meta.total).toBe(0);
  });

  it("finds products by the start of every word, titles first", async () => {
    const cards = await all({ q: "  APPLE iph " });
    expect(cards.length).toBeGreaterThan(0);
    for (const c of cards) {
      const { searchText } = byId.get(c.id)!;
      expect(searchText).toMatch(/(^| )apple/);
      expect(searchText).toMatch(/(^| )iph/);
    }
    const inTitle = (c: PublicProductCard) =>
      /\bapple/i.test(c.title) && /\biph/i.test(c.title);
    const titles = cards.filter((c) => c.stock > 0).map(inTitle);
    expect(titles[0]).toBe(true);
    expect(titles).toEqual([...titles].sort((a, b) => Number(b) - Number(a)));

    // An Arabic keyboard's ي finds the Persian ی.
    const fa = byId.get(cards.find(inTitle)!.id)!.title.fa;
    if (fa) {
      const q = fa.split(" ")[0]!.replaceAll("ی", "ي");
      expect((await list({ q })).meta.total).toBeGreaterThan(0);
    }
    expect((await list({ q: ".*" })).meta.total).toBe(0);
    expect((await list({ q: "zzzz" })).meta.total).toBe(0);
    expect((await list({ q: " " })).meta.total).toBe(onOffer.length);
  });

  it("refuses bad input", async () => {
    for (const query of [
      { sort: "cheapest" },
      { cursor: "abc" },
      { category: "a b" },
      { q: "x".repeat(101) },
      { q: ["a", "b"] },
      { unknown: "1" },
    ]) {
      const res = await request(app)
        .get("/api/v1/products")
        .query(query)
        .expect(422);
      expect(res.body).toMatchObject({ error: { code: "VALIDATION_ERROR" } });
    }
  });
});

it("an empty shop is an empty list, not an error", async () => {
  expect(await list()).toEqual({
    data: [],
    meta: { nextCursor: null, total: 0 },
  });
});
