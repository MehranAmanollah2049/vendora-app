import mongoose from "mongoose";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { buildDemoData, insertDemoData } from "../../seed/demo.js";
import { createApp } from "../../src/app.js";
import { getEnv } from "../../src/config/env.js";
import { settleAfterResponse } from "../../src/lib/after-response.js";
import { SearchTerm } from "../../src/modules/search/search-term.model.js";
import type {
  PublicSuggestions,
  PublicTrending,
} from "../../src/modules/search/search.types.js";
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

beforeEach(() =>
  insertDemoData(mongoose.connection.db!, data, { priceHistory: false }),
);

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

describe("GET /search/heard", () => {
  const gemini = vi.fn<typeof fetch>();
  const key = getEnv().GEMINI_API_KEY;
  const answers = (text: string) =>
    gemini.mockImplementation(() =>
      Promise.resolve(
        Response.json({ candidates: [{ content: { parts: [{ text }] } }] }),
      ),
    );
  beforeEach(() => {
    vi.stubGlobal("fetch", gemini.mockReset());
    gemini.mockRejectedValue(new TypeError("fetch failed"));
    getEnv().GEMINI_API_KEY = "test-key";
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    getEnv().GEMINI_API_KEY = key;
  });
  const understood = async (q: string | string[], more: object = {}) => {
    const res = await get("/search/heard", { q, ...more }, "fa").expect(200);
    return (res.body as { data: { text: string | null } }).data.text;
  };

  it("turns what was said into words that find products", async () => {
    for (const said of ["آیفون", "air pods", "sumsung tv", "مک بوک"]) {
      const text = await understood(["xqzv", said]);
      expect((await results({ q: text })).meta.total).toBeGreaterThan(0);
    }
    expect(await understood("آیفون")).toBe("iphone");
    // Nothing to ask: every word was found.
    expect(gemini).not.toHaveBeenCalled();
  });

  it("asks what was meant when words are left over", async () => {
    answers("Headphones\n");
    expect(await understood("something to listen to music with")).toBe(
      "headphones",
    );
    // Only what finds something counts.
    answers("Flying carpet");
    expect(await understood("xqzv")).toBeNull();
    expect(await understood("red shoes")).toBe("shoes");
  });

  it("goes by sound alone without Gemini, or after 30 in an hour", async () => {
    expect(await understood("red shoes")).toBe("shoes");
    expect(await understood("xqzv")).toBeNull();
    answers("headphones");
    for (let i = 2; i < 30; i++) await understood("xqzv");
    expect(gemini).toHaveBeenCalledTimes(30);
    expect(await understood("xqzv")).toBeNull();
    expect(gemini).toHaveBeenCalledTimes(30);
  });

  it("finds brands alone when only they are searched", async () => {
    expect(await understood("sam sung", { in: "brands" })).toBe("samsung");
    expect(await understood("headphones", { in: "brands" })).toBeNull();
  });

  it("finds stores alone when only they are searched", async () => {
    expect(await understood("tech hub", { in: "stores" })).toBe("techhub");
    expect(await understood("samsung", { in: "stores" })).toBeNull();
  });

  it("refuses a bad query", async () => {
    for (const q of [undefined, " ", "x".repeat(101), Array(6).fill("a")]) {
      await get("/search/heard", { q }).expect(422);
    }
    await get("/search/heard", { q: "a", in: "cities" }).expect(422);
  });
});

describe("POST /search/voice", () => {
  const say = (type = "audio/webm;codecs=opus", origin = APP_ORIGIN) =>
    request(app)
      .post("/api/v1/search/voice")
      .set("Origin", origin)
      .set("Content-Type", type)
      .send(Buffer.from("sound"));
  const gemini = vi.fn<typeof fetch>();
  const key = getEnv().GEMINI_API_KEY;
  beforeEach(() => {
    vi.stubGlobal("fetch", gemini.mockReset());
    getEnv().GEMINI_API_KEY = "test-key";
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    getEnv().GEMINI_API_KEY = key;
  });

  it("writes down the recording", async () => {
    gemini.mockResolvedValue(
      Response.json({
        candidates: [{ content: { parts: [{ text: " iPhone\n ڕەش " }] } }],
      }),
    );
    const res = await say().expect(200);
    expect(res.body).toEqual({ data: { text: "iPhone ڕەش" } });
    // It knows what the shop sells.
    expect(gemini.mock.calls[0]![1]!.body).toContain("Samsung");
    expect(gemini.mock.calls[0]![1]!.body).toContain(
      JSON.stringify({
        mimeType: "audio/webm",
        data: Buffer.from("sound").toString("base64"),
      }),
    );
  });

  it("answers no words when nothing was said", async () => {
    gemini.mockResolvedValue(Response.json({ candidates: [{}] }));
    const res = await say().expect(200);
    expect(res.body).toEqual({ data: { text: "" } });
  });

  it("is unavailable without quota, a connection or a key", async () => {
    gemini.mockResolvedValueOnce(new Response("{}", { status: 429 }));
    gemini.mockRejectedValueOnce(new TypeError("fetch failed"));
    for (const reason of ["quota", "connection", "key"]) {
      if (reason === "key") getEnv().GEMINI_API_KEY = undefined;
      const res = await say().expect(503);
      expect(res.body).toMatchObject({ error: { code: "VOICE_UNAVAILABLE" } });
    }
  });

  it("takes only recordings, from its own site, 20 an hour", async () => {
    await say("text/plain").expect(415);
    await say("audio/webm", "https://evil.example").expect(403);
    gemini.mockImplementation(() => Promise.resolve(Response.json({})));
    for (let i = 1; i < 20; i++) await say().expect(200);
    await say().expect(429);
  });
});
