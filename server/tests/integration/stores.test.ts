import mongoose from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { buildDemoData, insertDemoData } from "../../seed/demo.js";
import { createApp } from "../../src/app.js";
import type { PublicStoreCard } from "../../src/modules/stores/store-card.types.js";
import type { PublicStoreFacets } from "../../src/modules/stores/store-list.types.js";
import { Store } from "../../src/modules/stores/store.model.js";
import { useTestDb } from "../helpers/db.js";

useTestDb();
const app = createApp();

const data = buildDemoData({
  now: new Date(),
  adminEmail: "admin@admin.com",
  adminPasswordHash: "unused",
  demoPasswordHash: "unused",
});

type List = {
  data: PublicStoreCard[];
  meta: {
    nextCursor: string | null;
    total: number;
    facets?: PublicStoreFacets;
  };
};
const get = (query: object = {}, locale = "en") =>
  request(app)
    .get("/api/v1/stores")
    .query(query)
    .set("Accept-Language", locale);
const list = async (query?: object, locale?: string) =>
  (await get(query, locale).expect(200)).body as List;
const slugs = async (query?: object) =>
  (await list(query)).data.map((s) => s.slug);
const facets = async (query: object = {}, locale?: string) =>
  (await list({ ...query, facets: "1" }, locale)).meta.facets!;
const set = (slug: string, change: object) =>
  Store.updateOne({ slug }, { $set: change });

beforeEach(() =>
  insertDemoData(mongoose.connection.db!, data, { priceHistory: false }),
);

it("seeded stores validate through their model", async () => {
  await Promise.all(data.stores.map((s) => new Store(s).validate()));
});

describe("GET /stores", () => {
  it("lists the active stores that sell something, as cards", async () => {
    const { data: cards, meta } = await list({}, "fa");
    expect(meta).toEqual({ nextCursor: null, total: 7 });
    expect(cards.find((s) => s.slug === "gadget-corner")).toMatchObject({
      name: "Gadget Corner",
      isPlatform: false,
      city: "اربیل",
      country: "عراق",
    });
    await set("techhub", { status: "suspended" });
    await set("home-nest", { "stats.productCount": 0 });
    const left = await slugs();
    expect(left).toHaveLength(5);
    expect(left).not.toContain("techhub");
    expect(left).not.toContain("home-nest");
  });

  it("sorts by sales, likes, rating, products and age", async () => {
    await set("sole-society", { likes: 9 });
    await set("techhub", { "rating.avg": 5, "rating.count": 2 });
    await set("home-nest", { "rating.avg": 5, "rating.count": 3 });
    const stores = await Store.find().lean();
    const by = (of: (s: (typeof stores)[number]) => number) =>
      stores.sort((a, b) => of(b) - of(a))[0]!.slug;
    expect((await slugs())[0]).toBe(by((s) => s.stats.salesCount));
    expect((await slugs({ sort: "liked" }))[0]).toBe("sole-society");
    expect((await slugs({ sort: "rating" })).slice(0, 2)).toEqual([
      "home-nest",
      "techhub",
    ]);
    expect((await slugs({ sort: "products" }))[0]).toBe(
      by((s) => s.stats.productCount),
    );
    expect((await slugs({ sort: "newest" }))[0]).toBe(
      by((s) => s.createdAt.getTime()),
    );
  });

  it("searches the name, whatever the case", async () => {
    expect(await slugs({ q: "HUB" })).toEqual(["techhub"]);
    expect(await slugs({ q: "nest home" })).toEqual(["home-nest"]);
    expect(await slugs({ q: "&" })).toEqual([]);
  });

  it("filters by what they sell, where and what they are", async () => {
    const electronics = await slugs({ cat: "electronics" });
    expect(electronics).toContain("techhub");
    expect(electronics).not.toContain("urban-threads");
    expect(await slugs({ cat: "nothing" })).toEqual([]);

    expect((await slugs({ country: "IQ" })).sort()).toEqual([
      "gadget-corner",
      "peak-outfitters",
      "sole-society",
    ]);
    expect(await slugs({ country: "IQ,US" })).toHaveLength(4);
    // A company too, but Official.
    expect(await slugs({ type: "official" })).toEqual(["vendora"]);
    expect(await slugs({ type: "company" })).not.toContain("vendora");
  });

  it("filters by the rating on the card", async () => {
    await Store.updateMany({}, { $set: { "rating.avg": 3 } });
    await set("techhub", { "rating.avg": 4.46 });
    await set("home-nest", { "rating.avg": 4.44 });
    expect(await slugs({ rating: "4.5" })).toEqual(["techhub"]);
    expect(await slugs({ rating: "4" })).toHaveLength(2);
  });

  it("goes by the sales running now and the usual shipping time", async () => {
    const offers = mongoose.connection.db!.collection("offers");
    const { _id } = data.stores.find((s) => s.slug === "techhub")!;
    await offers.updateMany({}, { $unset: { salePrice: 1 } });
    expect(await slugs({ deals: "1" })).toEqual([]);
    const day = 24 * 60 * 60 * 1000;
    await offers.updateOne(
      { storeId: _id, status: "active" },
      {
        $set: {
          salePrice: 1,
          saleStartsAt: new Date(Date.now() - day),
          saleEndsAt: new Date(Date.now() + day),
        },
      },
    );
    expect(await slugs({ deals: "1" })).toEqual(["techhub"]);

    await Store.updateMany({}, { $set: { "stats.shipsInDays": 2 } });
    await set("home-nest", { "stats.shipsInDays": 1 });
    expect(await slugs({ fast1d: "1" })).toEqual(["home-nest"]);
  });

  it("counts what each choice would leave", async () => {
    const query = { country: "IQ", type: "individual" };
    const found = await facets(query);
    for (const { slug, count } of found.categories) {
      expect(count).toBe((await slugs({ ...query, cat: slug })).length);
    }
    for (const { code, count } of found.countries) {
      expect(count).toBe((await slugs({ ...query, country: code })).length);
    }
    for (const [type, count] of Object.entries(found.type)) {
      expect(count).toBe((await slugs({ ...query, type })).length);
    }
    for (const [rating, count] of Object.entries(found.rating)) {
      expect(count).toBe((await slugs({ ...query, rating })).length);
    }
    expect(found.deals).toBe((await slugs({ ...query, deals: "1" })).length);
    expect(found.fast1d).toBe((await slugs({ ...query, fast1d: "1" })).length);

    // The same choices in the same order, whatever is chosen.
    const all = await facets();
    expect(found.countries.map((c) => c.code)).toEqual(
      all.countries.map((c) => c.code),
    );
    expect(all.countries[0]).toEqual({ code: "IQ", name: "Iraq", count: 3 });
    expect((await facets({}, "fa")).countries[0]!.name).toBe("عراق");
    expect((await list()).meta.facets).toBeUndefined();
  });

  it("pages through many stores, each once, in every sort", async () => {
    const { _id, ...base } = data.stores[1]!;
    await Store.insertMany(
      Array.from({ length: 30 }, (_, i) => ({
        ...base,
        name: `Store ${i}`,
        slug: `store-${i}`,
        rating: { avg: 4 + (i % 7) / 100, count: i % 3 },
      })),
    );
    for (const sort of ["popular", "liked", "rating", "products", "newest"]) {
      const first = await list({ sort });
      expect(first.data).toHaveLength(24);
      const { data: rest, meta } = await list({
        sort,
        cursor: first.meta.nextCursor!,
      });
      expect(meta).toEqual({ nextCursor: null, total: 37 });
      const seen = [...first.data, ...rest].map((s) => s.slug);
      expect(new Set(seen).size).toBe(37);
    }
  });

  it.each([
    { sort: "best" },
    { rating: "3" },
    { country: "Iraq" },
    { type: "shop" },
    { deals: "yes" },
    { cat: "A b" },
    { cursor: "abc" },
    { seller: "techhub" },
  ])("refuses %o", async (query) => {
    await get(query).expect(422);
  });

  it("is an empty list in an empty shop", async () => {
    await mongoose.connection.db!.dropDatabase();
    expect(await list({ facets: "1" })).toEqual({
      data: [],
      meta: {
        nextCursor: null,
        total: 0,
        facets: {
          categories: [],
          countries: [],
          rating: { 4.5: 0, 4: 0 },
          type: { official: 0, company: 0, individual: 0 },
          deals: 0,
          fast1d: 0,
        },
      },
    });
  });
});
