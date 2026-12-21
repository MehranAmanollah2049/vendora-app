import mongoose from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { buildDemoData, insertDemoData } from "../../seed/demo.js";
import { createApp } from "../../src/app.js";
import { getEnv } from "../../src/config/env.js";
import { inTransaction } from "../../src/lib/after-commit.js";
import { settleAfterResponse } from "../../src/lib/after-response.js";
import { Offer } from "../../src/modules/catalog/offer.model.js";
import type { PublicProductCard } from "../../src/modules/catalog/product-card.types.js";
import type { PublicProductDetail } from "../../src/modules/catalog/product-detail.types.js";
import {
  addSales,
  refreshOfferStats,
  refreshRating,
} from "../../src/modules/catalog/product-stats.service.js";
import { Product } from "../../src/modules/catalog/product.model.js";
import { Review } from "../../src/modules/reviews/review.model.js";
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
const live = data.offers.filter((o) => o.status === "active" && o.stock > 0);
/** Sold by more than one store, in more than one color. */
const product = data.products.find((p) => {
  const own = live.filter((o) => o.productId.equals(p._id));
  return (
    p.variantAxes.includes("color") &&
    p.stats.sellerCount > 1 &&
    new Set(own.map((o) => String(o.variantId))).size > 1
  );
})!;
const productId = product._id;

const get = (idOrSlug: string, locale = "en") =>
  request(app)
    .get(`/api/v1/products/${idOrSlug}`)
    .set("Accept-Language", locale);
const detail = async (idOrSlug: string, locale?: string) =>
  ((await get(idOrSlug, locale).expect(200)).body as { data: object })
    .data as PublicProductDetail;

beforeEach(() => insertDemoData(mongoose.connection.db!, data));

describe("GET /products/:idOrSlug", () => {
  it("answers by id and by slug, for everyone and cached", async () => {
    const res = await get(product.slug).expect(200);
    expect(res.headers["cache-control"]).toContain("public");
    expect(await detail(String(productId))).toEqual(
      (res.body as { data: object }).data,
    );
    const leaf = data.categories.find((c) => c._id.equals(product.categoryId))!;
    expect((res.body as { data: object }).data).toMatchObject({
      id: String(productId),
      slug: product.slug,
      titleEn: product.title.en,
      images: product.images.map((i) => i.url),
      rating: {
        avg: product.stats.ratingAvg,
        count: product.stats.ratingCount,
      },
    });
    expect((await detail(product.slug)).categories.at(-1)).toEqual({
      slug: leaf.slug,
      name: leaf.name.en,
    });
  });

  it("gives the description in the page's language, with the English beside it", async () => {
    const inLocale = (locale: string) => detail(product.slug, locale);
    const { en, fa } = product.description;
    expect(await inLocale("fa")).toMatchObject({
      description: fa,
      original: { lang: "en", description: en },
    });
    expect(await inLocale("en")).toMatchObject({
      description: en,
      original: null,
    });
    // The specs too, in both languages.
    const [english, persian] = [await inLocale("en"), await inLocale("fa")];
    expect(english.specGroupsEn).toBeNull();
    expect(persian.specGroupsEn).toEqual(english.specGroups);
    expect(persian.specGroups).not.toEqual(english.specGroups);
    // Not translated: the English one, and nothing to go back to.
    await Product.updateOne(
      { _id: productId },
      { $unset: { "description.fa": 1 } },
    );
    expect(await inLocale("fa")).toMatchObject({
      description: en,
      original: null,
    });
  });

  it("translates a missing description once, and keeps a person's", async () => {
    const { en } = product.description;
    await Product.updateOne(
      { _id: productId },
      { description: { en, ar: "By hand" } },
    );
    const texts = { en: [en], fa: ["فارسی"], ar: ["آلة"], ckb: ["کوردی"] };
    const gemini = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({
        candidates: [
          {
            content: {
              parts: [{ text: JSON.stringify({ lang: "en", ...texts }) }],
            },
          },
        ],
      }),
    );
    vi.stubGlobal("fetch", gemini);
    const env = getEnv();
    const was = [env.TRANSLATE_DRIVER, env.GEMINI_API_KEY] as const;
    [env.TRANSLATE_DRIVER, env.GEMINI_API_KEY] = ["gemini", "test-key"];
    try {
      // English and Arabic have theirs: nothing to ask for.
      await detail(product.slug, "en");
      await detail(product.slug, "ar");
      await settleAfterResponse();
      expect(gemini).not.toHaveBeenCalled();
      expect((await detail(product.slug, "fa")).description).toBe(en);
      await detail(product.slug, "fa");
      await settleAfterResponse();
      expect(gemini).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
      [env.TRANSLATE_DRIVER, env.GEMINI_API_KEY] = was;
    }
    expect((await Product.findById(productId).lean())!.description).toEqual({
      en,
      fa: "فارسی",
      ar: "By hand",
      ckb: "کوردی",
    });
  });

  it("lists every variant's offers in stock, the cheapest first", async () => {
    const { variants, axes } = await detail(product.slug);
    expect(variants).toHaveLength(
      data.variants.filter((v) => v.productId.equals(productId)).length,
    );
    expect(variants.flatMap((v) => v.offers.map((o) => o.id)).sort()).toEqual(
      live
        .filter((o) => o.productId.equals(productId))
        .map((o) => String(o._id))
        .sort(),
    );
    for (const v of variants) {
      const prices = v.offers.map((o) => o.price);
      expect(prices).toEqual([...prices].sort((a, b) => a - b));
      // Every variant can be reached with the pickers.
      for (const axis of axes) {
        expect(axis.options.map((o) => o.value)).toContain(v.attrs[axis.key]);
      }
    }
  });

  it("starts at the price its card shows, for every product", async () => {
    const res = await request(app).get("/api/v1/products").expect(200);
    for (const card of (res.body as { data: PublicProductCard[] }).data) {
      const { variants } = await detail(card.id);
      const prices = variants.flatMap((v) => v.offers.map((o) => o.price));
      expect(prices.length ? Math.min(...prices) : 0, card.slug).toBe(
        card.price,
      );
    }
  });

  it("breaks a tie by the store's rating, then for Vendora", async () => {
    const variantId = live.find(
      (o) =>
        o.productId.equals(productId) &&
        live.filter((x) => x.variantId.equals(o.variantId)).length > 1,
    )!.variantId;
    const own = live.filter((o) => o.variantId.equals(variantId));
    await Offer.updateMany(
      { variantId },
      { $set: { price: 5000 }, $unset: { salePrice: 1 } },
    );
    const order = async () =>
      (await detail(product.slug)).variants
        .find((v) => v.id === String(variantId))!
        .offers.map((o) => o.store.slug);
    const slugs = await order();
    const last = slugs.at(-1)!;
    await Store.updateMany({}, { $set: { "rating.avg": 3 } });
    await Store.updateOne({ slug: last }, { $set: { "rating.avg": 5 } });
    expect((await order())[0]).toBe(last);
    await Store.updateMany(
      {},
      { $set: { "rating.avg": 3, isPlatform: false } },
    );
    await Store.updateOne({ slug: last }, { $set: { isPlatform: true } });
    expect((await order())[0]).toBe(last);
    expect(slugs).toHaveLength(own.length);
  });

  it("leaves out suspended stores, and says when a sale ends", async () => {
    const offer = live.find((o) => o.productId.equals(productId))!;
    const saleEndsAt = new Date(Date.now() + 30_000);
    await Offer.updateMany({ productId }, { $unset: { salePrice: 1 } });
    await Offer.updateOne(
      { _id: offer._id },
      {
        $set: {
          price: 1000,
          salePrice: 755,
          saleStartsAt: new Date(0),
          saleEndsAt,
          saleSold: 10,
          stock: 30,
        },
      },
    );
    const res = await get(product.slug).expect(200);
    const found = (res.body as { data: PublicProductDetail }).data;
    expect(found.nextSaleEnd).toBe(saleEndsAt.toISOString());
    const seconds = Number(
      /s-maxage=(\d+)/.exec(res.headers["cache-control"]!)![1],
    );
    expect(seconds).toBeLessThanOrEqual(30);
    expect(
      found.variants
        .flatMap((v) => v.offers)
        .find((o) => o.id === String(offer._id)),
    ).toMatchObject({
      price: 755,
      oldPrice: 1000,
      discountPct: 25,
      flashDeal: true,
      soldPct: 25,
      saleEndsAt: saleEndsAt.toISOString(),
    });

    await Store.updateOne(
      { _id: offer.storeId },
      { $set: { status: "suspended" } },
    );
    const { variants, nextSaleEnd } = await detail(product.slug);
    expect(nextSaleEnd).toBeNull();
    expect(
      variants.flatMap((v) => v.offers).some((o) => o.id === String(offer._id)),
    ).toBe(false);
  });

  it("groups the specs and writes everything in the page's language", async () => {
    const phone = data.products.find(
      (p) => p.title.fa && typeof p.specs.five_g === "boolean",
    )!;
    const { title, titleEn, specGroups } = await detail(phone.slug, "fa");
    expect(title).toBe(phone.title.fa);
    expect(titleEn).toBe(phone.title.en);
    const specs = specGroups.flatMap((g) => g.specs);
    expect(specs.map((s) => s.key).sort()).toEqual(
      Object.keys(phone.specs).sort(),
    );
    expect(new Set(specGroups.map((g) => g.name)).size).toBe(specGroups.length);
    expect(specs.find((s) => s.key === "five_g")).toMatchObject({
      type: "boolean",
      value: phone.specs.five_g,
    });
  });

  it("sends a merged product to the one it became; hides the others", async () => {
    const into = data.products.find((p) => p !== product)!;
    await Product.updateOne(
      { _id: productId },
      { $set: { status: "merged", mergedInto: into._id } },
    );
    for (const key of [product.slug, String(productId)]) {
      const res = await get(key).expect(308);
      expect(res.headers.location).toBe(`/api/v1/products/${into.slug}`);
    }
    for (const status of ["pending", "rejected", "hidden"]) {
      await Product.updateOne({ _id: into._id }, { $set: { status } });
      await get(into.slug).expect(404);
    }
    await get("nothing-like-it").expect(404);
    await get("0".repeat(24)).expect(404);
  });
});

describe("cached stats", () => {
  const statsOf = async () => (await Product.findById(productId).lean())!.stats;

  it("come out as the seed has them", async () => {
    await Product.updateOne(
      { _id: productId },
      {
        $set: {
          "stats.minPrice": 1,
          "stats.maxDiscountPct": 99,
          "stats.inStock": false,
          "stats.sellerCount": 0,
          "stats.ratingAvg": 0,
          "stats.ratingCount": 0,
        },
      },
    );
    await inTransaction(async (session) => {
      await refreshOfferStats(productId, session);
      await refreshRating(productId, session);
    });
    expect(await statsOf()).toEqual(product.stats);
  });

  it("follow offers, reviews and sales", async () => {
    await inTransaction(async (session) => {
      await Offer.updateMany({ productId }, { stock: 0 }, { session });
      await Review.updateMany({ productId }, { status: "hidden" }, { session });
      await refreshOfferStats(productId, session);
      await refreshRating(productId, session);
      await addSales(productId, 3, session);
    });
    expect(await statsOf()).toMatchObject({
      minPrice: null,
      maxDiscountPct: 0,
      inStock: false,
      sellerCount: 0,
      ratingAvg: 0,
      ratingCount: 0,
      salesCount: product.stats.salesCount + 3,
    });
  });

  it("stay right when two offers change at the same time", async () => {
    const [a, b] = live.filter((o) => o.productId.equals(productId));
    await Offer.updateMany(
      { productId, _id: mongoose.trusted({ $nin: [a!._id, b!._id] }) },
      { status: "paused" },
    );
    const change = (_id: mongoose.Types.ObjectId, price: number) =>
      inTransaction(async (session) => {
        await Offer.updateOne(
          { _id },
          { $set: { price }, $unset: { salePrice: 1 } },
          { session },
        );
        await refreshOfferStats(productId, session);
      });
    await Promise.all([change(a!._id, 7000), change(b!._id, 8000)]);
    expect((await statsOf()).minPrice).toBe(7000);
    await Promise.all([change(a!._id, 9000), change(b!._id, 9500)]);
    expect((await statsOf()).minPrice).toBe(9000);
  });
});
