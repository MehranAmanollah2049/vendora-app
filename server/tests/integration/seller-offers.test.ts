import mongoose, { Types } from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { buildDemoData, insertDemoData } from "../../seed/demo.js";
import { createApp } from "../../src/app.js";
import { Offer } from "../../src/modules/catalog/offer.model.js";
import { PricePoint } from "../../src/modules/catalog/price-point.model.js";
import { Product } from "../../src/modules/catalog/product.model.js";
import type {
  OfferCounts,
  SellerOffer,
} from "../../src/modules/seller/seller.types.js";
import { Store } from "../../src/modules/stores/store.model.js";
import { User } from "../../src/modules/users/user.model.js";
import { cookieHeader, createUser, signIn, type Jar } from "../helpers/auth.js";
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
const seller = data.stores.find((s) => !s.isPlatform)!;
/** A product with several variants nobody else's offers depend on here. */
const product = data.products.find(
  (p) =>
    p.status === "approved" &&
    data.variants.filter((v) => v.productId.equals(p._id)).length >= 3,
)!;
const variants = data.variants
  .filter((v) => v.productId.equals(product._id))
  .slice(0, 3);

const send = (
  jar: Partial<Jar>,
  method: "get" | "post" | "patch" | "delete",
  path: string,
  body?: object,
) =>
  request(app)
    [method](`/api/v1${path}`)
    .set("Origin", APP_ORIGIN)
    .set("Cookie", cookieHeader(jar))
    .set("X-CSRF-Token", jar.csrf_token ?? "")
    .send(body);

type Page = {
  data: SellerOffer[];
  meta: { page: number; total: number; counts: OfferCounts };
};
const list = async (query = "") =>
  (await send(jar, "get", `/seller/offers${query}`).expect(200)).body as Page;

let jar: Jar;
let other: Jar;
let storeId: Types.ObjectId;
/** The new store's three offers, oldest first: 10, 2 and 0 in stock. */
let ids: string[];
beforeEach(async () => {
  await insertDemoData(mongoose.connection.db!, data, { priceHistory: false });
  storeId = new Types.ObjectId();
  await Store.collection.insertOne({
    ...seller,
    _id: storeId,
    name: "New Shop",
    slug: "new-shop",
  });
  const user = await createUser({ email: "new@example.com" });
  await User.updateOne({ _id: user._id }, { storeId });
  jar = await signIn(app, "new@example.com");
  const demo = await createUser({ email: "demo@example.com" });
  await User.updateOne({ _id: demo._id }, { storeId: seller._id });
  other = await signIn(app, "demo@example.com");

  ids = [];
  for (const [i, stock] of [10, 2, 0].entries()) {
    const res = await send(jar, "post", "/seller/offers", {
      offers: [
        {
          variantId: String(variants[i]!._id),
          price: 50_000,
          stock,
          warrantyMonths: 12,
          shipsInDays: 2,
        },
      ],
    }).expect(201);
    ids.push((res.body as { data: { ids: string[] } }).data.ids[0]!);
  }
});

describe("GET /seller/offers", () => {
  it("needs a store", async () => {
    await send({}, "get", "/seller/offers").expect(401);
    await createUser({ email: "buyer@example.com" });
    const buyer = await signIn(app, "buyer@example.com");
    await send(buyer, "get", "/seller/offers").expect(403);
  });

  it("lists only the store's offers, newest first, with tab counts", async () => {
    const { data, meta } = await list();
    expect(data.map((o) => o.id)).toEqual([...ids].reverse());
    expect(meta.counts).toEqual({
      all: 3,
      active: 3,
      paused: 0,
      low: 1,
      out: 1,
    });
    expect(data[0]).toMatchObject({
      product: { id: String(product._id), slug: product.slug },
      price: 50_000,
      salePrice: null,
      stock: 0,
      reserved: 0,
      status: "active",
    });
    expect(data[0]!.variant.label).not.toBe("");
  });

  it("filters by tab and by title", async () => {
    expect((await list("?tab=low")).data.map((o) => o.id)).toEqual([ids[1]]);
    expect((await list("?tab=out")).data.map((o) => o.id)).toEqual([ids[2]]);
    const word = product.title.en.split(" ")[0]!;
    expect((await list(`?q=${encodeURIComponent(word)}`)).meta.total).toBe(3);
    expect((await list("?q=zzzqqq")).meta.total).toBe(0);
    await send(jar, "get", "/seller/offers?tab=nope").expect(422);
  });
});

describe("PATCH /seller/offers/:id", () => {
  const patch = (id: string, body: object, as = jar) =>
    send(as, "patch", `/seller/offers/${id}`, body);

  it("changes the price, refreshes the stats and records the price", async () => {
    const res = await patch(ids[0]!, { price: 30_000 }).expect(200);
    expect((res.body as { data: SellerOffer }).data.price).toBe(30_000);
    const p = await Product.findById(product._id).lean();
    expect(p!.stats.minPrice).toBeLessThanOrEqual(30_000);
    await expect
      .poll(() => PricePoint.countDocuments({ variantId: variants[0]!._id }))
      .toBeGreaterThan(0);
  });

  it("starts a new sale at 0 sold and ends it", async () => {
    await Offer.updateOne({ _id: ids[0] }, { saleSold: 7 });
    let res = await patch(ids[0]!, { salePrice: 40_000 }).expect(200);
    expect((res.body as { data: SellerOffer }).data.salePrice).toBe(40_000);
    let o = await Offer.findById(ids[0]).lean();
    expect(o!.saleSold).toBe(0);
    expect(o!.saleEndsAt!.getTime()).toBeGreaterThan(Date.now());

    // Only the end changes: the same sale goes on.
    await Offer.updateOne({ _id: ids[0] }, { saleSold: 3 });
    const end = new Date(Date.now() + 3 * 86_400_000).toISOString();
    await patch(ids[0]!, { salePrice: 40_000, saleEndsAt: end }).expect(200);
    o = await Offer.findById(ids[0]).lean();
    expect(o!.saleSold).toBe(3);
    expect(o!.saleEndsAt!.toISOString()).toBe(end);

    await patch(ids[0]!, { price: 40_000 }).expect(422);
    await patch(ids[0]!, { salePrice: 60_000 }).expect(422);
    res = await patch(ids[0]!, { salePrice: null }).expect(200);
    expect((res.body as { data: SellerOffer }).data.salePrice).toBeNull();
  });

  it("never takes stock below what unpaid orders hold", async () => {
    await Offer.updateOne({ _id: ids[1] }, { reserved: 2 });
    await patch(ids[1]!, { stock: 1 }).expect(409);
    await patch(ids[1]!, { stockBy: -1 }).expect(409);
    await patch(ids[1]!, { stockBy: 1 }).expect(200);
    await patch(ids[1]!, { stock: 5, stockBy: 1 }).expect(422);
    expect((await Offer.findById(ids[1]).lean())!.stock).toBe(3);
  });

  it("steps stock from concurrent presses without losing one", async () => {
    await Promise.all(
      Array.from({ length: 4 }, () => patch(ids[0]!, { stockBy: 1 })),
    );
    expect((await Offer.findById(ids[0]).lean())!.stock).toBe(14);
  });

  it("pauses and resumes, but not an offer in review", async () => {
    await patch(ids[0]!, { status: "paused" }).expect(200);
    expect((await list()).meta.counts.paused).toBe(1);
    await Offer.updateOne({ _id: ids[1] }, { status: "pending" });
    await patch(ids[1]!, { status: "active" }).expect(409);
    await patch(ids[1]!, { stock: 4 }).expect(200);
  });

  it("is 404 for another store's offer", async () => {
    await patch(ids[0]!, { price: 1 }, other).expect(404);
    await send(other, "delete", `/seller/offers/${ids[0]}`).expect(404);
  });
});

describe("DELETE /seller/offers/:id", () => {
  it("deletes it unless unpaid orders hold some", async () => {
    await Offer.updateOne({ _id: ids[0] }, { reserved: 1 });
    await send(jar, "delete", `/seller/offers/${ids[0]}`).expect(409);
    await send(jar, "delete", `/seller/offers/${ids[1]}`).expect(204);
    expect(await Offer.exists({ _id: ids[1] })).toBeNull();
  });
});

describe("POST /seller/offers/bulk", () => {
  type Bulk = {
    body: {
      data: {
        changed: number;
        paused: number;
        changedIds: string[];
        pausedIds: string[];
      };
    };
  };
  const bulk = async (body: object, as = jar, status = 200) =>
    (await send(as, "post", "/seller/offers/bulk", body).expect(
      status,
    )) as unknown as Bulk;

  it("pauses, resumes and deletes, pausing held ones instead", async () => {
    let res = await bulk({ ids, action: "pause" });
    expect(res.body.data).toMatchObject({ changed: 3, paused: 0 });
    expect([...res.body.data.changedIds].sort()).toEqual([...ids].sort());
    res = await bulk({ ids: ids.slice(0, 2), action: "resume" });
    expect(res.body.data.changed).toBe(2);

    await Offer.updateOne({ _id: ids[0] }, { reserved: 1 });
    res = await bulk({ ids, action: "delete" });
    expect(res.body.data).toMatchObject({
      changed: 2,
      paused: 1,
      pausedIds: [ids[0]],
    });
    const left = await Offer.find({ storeId }).lean();
    expect(left.map((o) => [String(o._id), o.status])).toEqual([
      [ids[0], "paused"],
    ]);
  });

  it("leaves other stores' offers alone", async () => {
    const res = await bulk({ ids, action: "delete" }, other);
    expect(res.body.data).toMatchObject({ changed: 0, paused: 0 });
    expect(await Offer.countDocuments({ storeId })).toBe(3);
    await bulk({ ids: [], action: "pause" }, jar, 422);
  });
});

describe("POST /seller/offers/restore", () => {
  const restore = (body: object, as = jar) =>
    send(as, "post", "/seller/offers/restore", body);

  it("puts a deleted offer back as it was", async () => {
    await Offer.updateOne({ _id: ids[0] }, { saleSold: 4 });
    await send(jar, "delete", `/seller/offers/${ids[0]}`).expect(204);
    // Another store can't bring it back.
    let res = await restore({ ids: [ids[0]] }, other).expect(200);
    expect(res.body).toEqual({ data: { restored: 0 } });

    res = await restore({ ids: [ids[0]] }).expect(200);
    expect(res.body).toEqual({ data: { restored: 1 } });
    const back = await Offer.findById(ids[0]).lean();
    expect(back).toMatchObject({ stock: 10, saleSold: 4, status: "active" });
    // Only once.
    res = await restore({ ids: [ids[0]] }).expect(200);
    expect(res.body).toEqual({ data: { restored: 0 } });
  });

  it("restores a bulk delete", async () => {
    await send(jar, "post", "/seller/offers/bulk", {
      ids,
      action: "delete",
    }).expect(200);
    const res = await restore({ ids }).expect(200);
    expect(res.body).toEqual({ data: { restored: 3 } });
    expect(await Offer.countDocuments({ storeId })).toBe(3);
  });

  it("is a conflict when the variant is sold again", async () => {
    await send(jar, "delete", `/seller/offers/${ids[0]}`).expect(204);
    await send(jar, "post", "/seller/offers", {
      offers: [
        {
          variantId: String(variants[0]!._id),
          price: 40_000,
          stock: 1,
          warrantyMonths: 0,
          shipsInDays: 1,
        },
      ],
    }).expect(201);
    await restore({ ids: [ids[0]] }).expect(409);
  });
});
