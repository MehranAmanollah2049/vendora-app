import mongoose from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { effectivePrice } from "../../seed/data/offers.js";
import { buildDemoData, insertDemoData } from "../../seed/demo.js";
import { createApp } from "../../src/app.js";
import type {
  PublicDealCard,
  PublicProductCard,
} from "../../src/modules/catalog/product-card.types.js";
import type { PublicFacets } from "../../src/modules/catalog/product-facets.types.js";
import {
  DEAL_SORTS,
  PRODUCT_SORTS,
} from "../../src/modules/catalog/product-list.schemas.js";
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
const facets = async (query: Record<string, string>) => {
  const { meta } = await list({ ...query, facets: "1" });
  return meta as Page["meta"] & { facets: PublicFacets };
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
  beforeEach(() =>
    insertDemoData(mongoose.connection.db!, data, { priceHistory: false }),
  );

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

  it.each<Record<string, string>>([
    {},
    { brand: "apple,samsung", in_stock: "1" },
    { category: "cell-phones", "attr.storage": "256_gb", warranty: "1" },
    { category: "mens-clothing", "attr.size": "m", "attr.color": "black" },
    { category: "mens-shoes", "attr.shoe_type": "running", seller: "vendora" },
    { category: "electronics", discount_min: "10", ships_within: "1" },
    { q: "apple", price_min: "50000", price_max: "150000" },
  ])("counts what each choice would show: %j", async (query) => {
    const { facets: f, total } = await facets(query);
    const choices: [Record<string, string>, number][] = [
      ...[...f.category.path, ...f.category.options].map(
        (c): [Record<string, string>, number] => [
          { category: c.slug },
          c.count,
        ],
      ),
      ...f.brands
        .slice(0, 8)
        .map((b): [Record<string, string>, number] => [
          { brand: b.slug },
          b.count,
        ]),
      ...f.sellers.map((s): [Record<string, string>, number] => [
        { seller: s.slug },
        s.count,
      ]),
      ...f.attributes.flatMap((a): [Record<string, string>, number][] =>
        a.type === "number"
          ? []
          : a.type === "boolean"
            ? [[{ [`attr.${a.key}`]: "1" }, a.count]]
            : a.options.map((o) => [{ [`attr.${a.key}`]: o.value }, o.count]),
      ),
      ...Object.entries(f.rating).map(
        ([rating, n]): [Record<string, string>, number] => [{ rating }, n],
      ),
      ...Object.entries(f.discount).map(
        ([step, n]): [Record<string, string>, number] => [
          { discount_min: step },
          n,
        ],
      ),
      [{ in_stock: "1" }, f.inStock],
      [{ ships_within: "1" }, f.shipsWithin],
      [{ warranty: "1" }, f.warranty],
    ];
    expect(total).toBeGreaterThan(0);
    const totals = await Promise.all(
      choices.map(async ([choice]) => {
        const { meta } = await list({ ...query, ...choice });
        return [choice, meta.total];
      }),
    );
    expect(totals).toEqual(choices);
  });

  it("shows the filters of the deepest category all results share", async () => {
    const keys = async (query: Record<string, string>) =>
      (await facets(query)).facets.attributes.map((a) => a.key);
    expect(await keys({})).toEqual([]);
    expect(await keys({ category: "electronics" })).toEqual([]);
    // Color, inherited, comes third.
    expect(await keys({ category: "cell-phones" })).toEqual([
      "storage",
      "ram",
      "color",
      "screen_size",
      "battery",
      "operating_system",
      "five_g",
    ]);
    expect(await keys({ category: "men" })).toEqual(["color"]);
    // Without a category, when the results sit in one.
    expect(await keys({ brand: "penguin" })).toEqual([
      "format",
      "language",
      "genre",
      "pages",
    ]);
    // Nothing left: the filters on screen stay.
    expect(await keys({ category: "cell-phones", price_max: "1" })).toContain(
      "storage",
    );
  });

  it("wants one variant in stock with every chosen value", async () => {
    const query = {
      category: "mens-clothing",
      "attr.size": "m",
      "attr.color": "black",
    };
    const cards = await all(query);
    expect(cards.length).toBeGreaterThan(0);
    const variants = data.variants.filter(
      (v) =>
        String(v.productId) === cards[0]!.id &&
        v.attrs.size === "m" &&
        v.attrs.color === "black",
    );
    await collection("offers").updateMany(
      { variantId: { $in: variants.map((v) => v._id) } },
      { $set: { stock: 0 } },
    );
    const left = (await all(query)).map((c) => c.id);
    expect(left).toEqual(cards.slice(1).map((c) => c.id));
  });

  it("filters prices and numbers within their bounds", async () => {
    const { facets: f } = await facets({ category: "cell-phones" });
    const prices = (await all({ category: "cell-phones", in_stock: "1" })).map(
      (c) => c.price,
    );
    expect(f.price).toEqual({
      min: Math.min(...prices),
      max: Math.max(...prices),
    });
    const within = await all({
      category: "cell-phones",
      price_min: "50000",
      price_max: "100000",
    });
    expect(within).toHaveLength(
      prices.filter((p) => p >= 50_000 && p <= 100_000).length,
    );

    const battery = (c: PublicProductCard) =>
      byId.get(c.id)!.specs.battery as number;
    const big = await all({
      category: "cell-phones",
      "attr.battery_min": "5000",
    });
    expect(big.length).toBeGreaterThan(0);
    expect(big.every((c) => battery(c) >= 5000)).toBe(true);
    // The bounds don't follow their own filter.
    const own = await facets({
      category: "cell-phones",
      "attr.battery_min": "5000",
    });
    expect(own.facets.attributes.find((a) => a.key === "battery")).toEqual(
      f.attributes.find((a) => a.key === "battery"),
    );
  });

  it("ignores attributes the results don't have, and pages with filters", async () => {
    const plain = await list({ category: "laptops" });
    const odd = await list({
      category: "laptops",
      "attr.shoe_size": "9",
      "attr.ram": "6_gb",
    });
    expect(odd.meta.total).toBe(plain.meta.total);
    const query = { category: "electronics", in_stock: "1" };
    const cards = await all(query);
    expect(new Set(cards.map((c) => c.id)).size).toBe(
      (await list(query)).meta.total,
    );
  });

  it("goes down the category tree; a leaf shows its siblings", async () => {
    const level = async (category?: string) => {
      const { path, options } = (await facets(category ? { category } : {}))
        .facets.category;
      return [path.map((c) => c.slug), options.map((c) => c.slug)];
    };
    const [none, top] = await level();
    expect(none).toEqual([]);
    expect(top).toContain("electronics");
    const men = [
      ["clothing-shoes-jewelry", "men"],
      ["mens-clothing", "mens-shoes"],
    ];
    expect(await level("men")).toEqual(men);
    expect(await level("mens-shoes")).toEqual(men);
  });

  it("keeps a chosen brand in the list, and Vendora first", async () => {
    const { facets: f } = await facets({ category: "books", brand: "apple" });
    expect(f.brands.find((b) => b.slug === "apple")?.count).toBe(0);
    expect((await facets({})).facets.sellers[0]).toMatchObject({
      slug: "vendora",
      isPlatform: true,
    });
  });

  it("refuses bad input", async () => {
    for (const query of [
      { attrs: "x" },
      { "attr.Size": "m" },
      { "attr.size": "a b" },
      { "attr.size": ["m", "l"] },
      { price_min: "-5" },
      { rating: "5" },
      { discount_min: "20" },
      { in_stock: "yes" },
      { brand: "apple,," },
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

describe("GET /deals", () => {
  beforeEach(() =>
    insertDemoData(mongoose.connection.db!, data, { priceHistory: false }),
  );
  const DAY = 24 * 60 * 60 * 1000;
  type Deals = {
    data: PublicDealCard[];
    meta: Page["meta"] & {
      deals: {
        total: number;
        maxDiscountPct: number;
        nextEndsAt: string | null;
      };
      facets?: PublicFacets;
    };
  };
  const deals = async (query: Record<string, string> = {}) => {
    const res = await request(app)
      .get("/api/v1/deals")
      .query(query)
      .expect(200);
    return res.body as Deals;
  };
  const allDeals = async (query: Record<string, string> = {}) => {
    const cards: PublicDealCard[] = [];
    let cursor: string | null = null;
    do {
      const page: Deals = await deals({ ...query, ...(cursor && { cursor }) });
      cards.push(...page.data);
      cursor = page.meta.nextCursor;
    } while (cursor);
    return cards;
  };
  const live = data.offers.filter(
    (o) =>
      o.status === "active" &&
      o.stock > 0 &&
      effectivePrice(o, now) < o.price &&
      o.saleEndsAt!.getTime() <= now.getTime() + 7 * DAY,
  );
  const products = new Set(live.map((o) => String(o.productId)));

  it.each(DEAL_SORTS)("pages through every deal once by %s", async (sort) => {
    const cards = await allDeals({ sort });
    expect(cards.length).toBeGreaterThan(24);
    expect(new Set(cards.map((c) => c.id))).toEqual(products);
    expect(cards).toHaveLength(products.size);
    const value = {
      "biggest-discount": (c: PublicDealCard) => -c.discountPct,
      "ending-soon": (c: PublicDealCard) => Date.parse(c.saleEndsAt),
      "best-selling": (c: PublicDealCard) => -byId.get(c.id)!.stats.salesCount,
      "lowest-price": (c: PublicDealCard) => c.price,
      newest: (c: PublicDealCard) => -byId.get(c.id)!.createdAt.getTime(),
    }[sort];
    const values = cards.map(value);
    expect(values).toEqual([...values].sort((a, b) => a - b));
  });

  it("puts the biggest discount first, and sums up all of them", async () => {
    const { data: cards, meta } = await deals({ rating: "4" });
    const every = await allDeals();
    expect(meta.total).toBeLessThan(every.length);
    expect(cards[0]!.discountPct).toBe(
      Math.max(...cards.map((c) => c.discountPct)),
    );
    expect(meta.deals).toEqual({
      total: every.length,
      maxDiscountPct: every[0]!.discountPct,
      nextEndsAt: every.map((c) => c.saleEndsAt).sort()[0],
    });
  });

  it("filters by the offers on sale alone, with their counts", async () => {
    const { meta } = await deals({ facets: "1" });
    const seller = meta.facets!.sellers.find((s) => s.count > 0)!;
    const store = data.stores.find((s) => s.slug === seller.slug)!;
    const own = new Set(
      live.filter((o) => o.storeId.equals(store._id)).map((o) => o.productId),
    );
    const ids = new Set([...own].map(String));
    const cards = await allDeals({ seller: seller.slug });
    expect(new Set(cards.map((c) => c.id))).toEqual(ids);
    expect(seller.count).toBe(ids.size);
  });

  it("drops a deal as it ends, also from the caches", async () => {
    const [first] = (await deals()).data;
    const productId = new mongoose.Types.ObjectId(first!.id);
    await collection("offers").updateMany(
      { productId },
      { $set: { saleEndsAt: new Date(Date.now() + 5000) } },
    );
    const res = await request(app).get("/api/v1/deals").expect(200);
    expect(res.headers["cache-control"]).toMatch(/s-maxage=[1-5],/);
    await collection("offers").updateMany(
      { productId },
      { $set: { saleEndsAt: new Date(Date.now() - 1), saleRepeats: false } },
    );
    const left = await allDeals();
    expect(left.map((c) => c.id)).not.toContain(first!.id);
    expect(left).toHaveLength(products.size - 1);
  });

  it("starts a repeating sale again when it ends, within 7 days", async () => {
    const [first] = (await deals()).data;
    const productId = new mongoose.Types.ObjectId(first!.id);
    // Two whole windows and an hour ago: the next end is in 6 days, 23 hours.
    const ended = Date.now() - 14 * DAY - DAY / 24;
    await collection("offers").updateMany(
      { productId, salePrice: { $exists: true } },
      { $set: { saleEndsAt: new Date(ended) } },
    );
    // At once, as two visitors would.
    const [a, b] = await Promise.all([deals(), deals()]);
    for (const page of [a, b]) {
      const again = page.data.find((c) => c.id === first!.id)!;
      expect(Date.parse(again.saleEndsAt)).toBe(ended + 21 * DAY);
      expect(again).toMatchObject({ price: first!.price, soldPct: 0 });
    }
  });

  it("is empty without sales", async () => {
    await collection("offers").updateMany({}, { $unset: { salePrice: 1 } });
    expect(await deals({ facets: "1" })).toMatchObject({
      data: [],
      meta: {
        total: 0,
        nextCursor: null,
        deals: { total: 0, maxDiscountPct: 0, nextEndsAt: null },
      },
    });
  });

  it.each([{ q: "sony" }, { sort: "top-rated" }, { cursor: "x" }])(
    "refuses %o",
    async (query) => {
      await request(app).get("/api/v1/deals").query(query).expect(422);
    },
  );
});
