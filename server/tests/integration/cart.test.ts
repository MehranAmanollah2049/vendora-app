import mongoose from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { buildDemoData, insertDemoData } from "../../seed/demo.js";
import { createApp } from "../../src/app.js";
import { Cart } from "../../src/modules/cart/cart.model.js";
import type { PublicCart } from "../../src/modules/cart/cart.types.js";
import { Offer } from "../../src/modules/catalog/offer.model.js";
import { Product } from "../../src/modules/catalog/product.model.js";
import type { PublicList } from "../../src/modules/lists/list.types.js";
import { Store } from "../../src/modules/stores/store.model.js";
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

/** Plain offers (no sale) of two stores, each of another product. */
const plain = data.offers.filter(
  (o) => o.status === "active" && o.stock > 10 && !o.salePrice,
);
const a = plain[0]!;
const b = plain.find(
  (o) => o.storeId.equals(a.storeId) && !o.productId.equals(a.productId),
)!;
const c = plain.find((o) => !o.storeId.equals(a.storeId))!;
const [idA, idB, idC] = [a, b, c].map((o) => o._id.toHexString()) as [
  string,
  string,
  string,
];

type Method = "post" | "patch" | "delete";
const send = (jar: Jar, method: Method, path: string, body?: object) =>
  request(app)
    [method](`/api/v1${path}`)
    .set("Origin", APP_ORIGIN)
    .set("Cookie", cookieHeader(jar))
    .set("X-CSRF-Token", jar.csrf_token)
    .send(body);
const cartIn = (res: { body: unknown }) =>
  (res.body as { data: PublicCart }).data;
const change = async (jar: Jar, method: Method, path: string, body?: object) =>
  cartIn(await send(jar, method, path, body).expect(200));
const add = (jar: Jar, offerId: string, qty = 1) =>
  change(jar, "post", "/cart/items", { offerId, qty });
const read = async (jar: Jar) => {
  const res = await request(app)
    .get("/api/v1/cart")
    .set("Cookie", cookieHeader(jar))
    .expect(200);
  expect(res.headers["cache-control"]).toBe("no-store");
  return cartIn(res);
};
const preview = (items: object[], locale = "en") =>
  request(app)
    .post("/api/v1/cart/preview")
    .set("Origin", APP_ORIGIN)
    .set("Accept-Language", locale)
    .send({ items });
const linesOf = (cart: PublicCart) => cart.shipments.flatMap((s) => s.lines);
const settings = (set: object) =>
  mongoose.connection.db!.collection("settings").updateOne({}, { $set: set });
const favorites = async (jar: Jar) => {
  const res = await request(app)
    .get("/api/v1/lists")
    .set("Cookie", cookieHeader(jar))
    .expect(200);
  return (res.body as { data: PublicList[] }).data[0]!;
};

let jar: Jar;
beforeEach(async () => {
  await insertDemoData(mongoose.connection.db!, data, { priceHistory: false });
  await createUser();
  jar = await signIn(app);
});

describe("changing the cart", () => {
  it("adds up, changes and removes, at most 10 of one", async () => {
    expect((await read(jar)).shipments).toEqual([]);
    await add(jar, idA, 2);
    expect(linesOf(await add(jar, idA, 3))[0]).toMatchObject({
      offerId: idA,
      qty: 5,
      max: 10,
      priceWas: null,
      lowered: false,
    });
    expect(linesOf(await add(jar, idA, 9))[0]!.qty).toBe(10);
    const four = await change(jar, "patch", `/cart/items/${idA}`, { qty: 4 });
    expect(four.totals.itemCount).toBe(4);
    await change(jar, "delete", `/cart/items/${idA}`);
    const empty = await change(jar, "delete", `/cart/items/${idA}`);
    expect(empty.totals).toEqual({
      itemCount: 0,
      items: 0,
      discount: 0,
      shipping: 0,
      total: 0,
    });
  });

  it("loses no change of several at once", async () => {
    await add(jar, idC);
    const all = await Promise.all([
      send(jar, "post", "/cart/items", { offerId: idA, qty: 1 }),
      send(jar, "post", "/cart/items", { offerId: idB, qty: 1 }),
      send(jar, "post", "/cart/items", { offerId: idA, qty: 1 }),
    ]);
    expect(all.map((r) => r.status)).toEqual([200, 200, 200]);
    const cart = await read(jar);
    expect(linesOf(cart).find((l) => l.offerId === idA)!.qty).toBe(2);
    expect(cart.totals.itemCount).toBe(4);
  });

  it("refuses bad input, sold-out offers and a 51st line", async () => {
    const post = (body: object) => send(jar, "post", "/cart/items", body);
    await post({ offerId: idA, qty: 0 }).expect(422);
    await post({ offerId: idA, qty: 11 }).expect(422);
    await post({ offerId: "x", qty: 1 }).expect(422);
    await post({ offerId: idA, qty: 1, price: 1 }).expect(422);
    await post({ offerId: "f".repeat(24), qty: 1 }).expect(404);
    await send(jar, "patch", `/cart/items/${idA}`, { qty: 2 }).expect(404);

    // All of it is held by unpaid orders.
    await Offer.updateOne({ _id: a._id }, { reserved: a.stock });
    const res = await post({ offerId: idA, qty: 1 }).expect(409);
    expect(res.body).toMatchObject({ error: { code: "OUT_OF_STOCK" } });

    await add(jar, idB);
    await Cart.updateOne(
      {},
      {
        $set: {
          items: plain
            .slice(3, 53)
            .map((o) => ({ offerId: o._id, qty: 1, price: 1 })),
        },
      },
    );
    const extra = plain[60]!._id.toHexString();
    await post({ offerId: extra, qty: 1 }).expect(409);
  });

  it("is each person's own, and needs a session", async () => {
    await request(app).get("/api/v1/cart").expect(401);
    await add(jar, idA);
    await createUser({ email: "other@example.com" });
    const other = await signIn(app, "other@example.com");
    expect((await read(other)).shipments).toEqual([]);
    await change(other, "delete", `/cart/items/${idA}`);
    expect(linesOf(await read(jar))).toHaveLength(1);
  });
});

describe("reading the cart", () => {
  it("groups by store and charges each shipment on its own", async () => {
    await settings({ shippingFee: 500, freeShippingOver: 5000 });
    await Offer.updateOne({ _id: a._id }, { price: 3000 });
    await Offer.updateOne({ _id: b._id }, { price: 2000, shipsInDays: 9 });
    await Offer.updateOne({ _id: c._id }, { price: 4999 });
    await add(jar, idA);
    await add(jar, idC);
    const cart = await add(jar, idB);
    expect(cart.shipments.map((s) => [s.subtotal, s.shippingFee])).toEqual([
      [5000, 0],
      [4999, 500],
    ]);
    expect(cart.shipments[0]!.lines.map((l) => l.offerId)).toEqual([idA, idB]);
    expect(cart.shipments[0]!.shipsInDays).toBe(9);
    expect(cart.totals).toMatchObject({ shipping: 500, total: 10_499 });

    await settings({ freeShippingOver: null });
    expect((await read(jar)).totals.shipping).toBe(1000);
  });

  it("counts a sale as a discount", async () => {
    await Offer.updateOne(
      { _id: a._id },
      {
        price: 10_000,
        salePrice: 7500,
        saleStartsAt: new Date(Date.now() - 1000),
        saleEndsAt: new Date(Date.now() + 60_000),
      },
    );
    const cart = await add(jar, idA, 2);
    expect(linesOf(cart)[0]).toMatchObject({
      price: 7500,
      oldPrice: 10_000,
      discountPct: 25,
    });
    expect(cart.totals).toMatchObject({ items: 20_000, discount: 5000 });
  });

  it("says when a price or the stock changed", async () => {
    await add(jar, idA, 5);
    await Offer.updateOne(
      { _id: a._id },
      { price: a.price + 100, stock: 4, reserved: 2 },
    );
    const cart = await read(jar);
    expect(linesOf(cart)[0]).toMatchObject({
      price: a.price + 100,
      priceWas: a.price,
      stock: 2,
      max: 2,
      qty: 2,
      lowered: true,
    });
    expect(cart.totals.itemCount).toBe(2);
    // Adding it again takes today's price.
    expect(linesOf(await add(jar, idA))[0]!.priceWas).toBeNull();
  });

  it.each([
    [
      "paused offer",
      () => Offer.updateOne({ _id: a._id }, { status: "paused" }),
    ],
    ["sold-out offer", () => Offer.updateOne({ _id: a._id }, { stock: 0 })],
    [
      "hidden product",
      () => Product.updateOne({ _id: a.productId }, { status: "hidden" }),
    ],
    [
      "closed store",
      () => Store.updateOne({ _id: a.storeId }, { status: "suspended" }),
    ],
  ])("keeps a %s on its line but out of the totals", async (_, close) => {
    await add(jar, idA, 2);
    await add(jar, idC);
    await close();
    const cart = await read(jar);
    expect(cart.shipments[0]).toMatchObject({ subtotal: 0, shippingFee: 0 });
    expect(cart.shipments[0]!.lines[0]).toMatchObject({ stock: 0, qty: 2 });
    expect(cart.totals.itemCount).toBe(1);
    expect(cart.totals.total).toBe(c.price + cart.shipments[1]!.shippingFee);
  });
});

describe("a guest's cart", () => {
  it("reads the same without a session, and stores nothing", async () => {
    const item = { offerId: idA, qty: 3, price: a.price - 1 };
    const cart = cartIn(await preview([item]).expect(200));
    expect(linesOf(cart)[0]).toMatchObject({ qty: 3, priceWas: a.price - 1 });
    expect(cart.saved).toEqual([]);
    expect(await Cart.countDocuments()).toBe(0);
    const fa = linesOf(cartIn(await preview([item], "fa").expect(200)))[0]!;
    expect(fa.variant.label).not.toMatch(/[0-9]/);
    await preview(Array.from({ length: 51 }, () => item)).expect(422);
  });

  it("joins the person's at sign-in", async () => {
    await add(jar, idA, 4);
    const cart = await change(jar, "post", "/cart/merge", {
      items: [
        { offerId: idA, qty: 9, price: a.price },
        { offerId: idC, qty: 2, price: c.price + 100 },
        { offerId: "f".repeat(24), qty: 1, price: 1 },
      ],
    });
    expect(linesOf(cart).map((l) => [l.offerId, l.qty, l.priceWas])).toEqual([
      [idA, 10, null],
      [idC, 2, c.price + 100],
    ]);
  });
});

describe("saved for later", () => {
  it("goes to Favorites and back, leaving no favorite behind", async () => {
    await add(jar, idA, 3);
    const saved = await change(jar, "post", `/cart/items/${idA}/save`);
    expect(saved.shipments).toEqual([]);
    expect(saved.saved.map((s) => s.offerId)).toEqual([idA]);
    expect((await favorites(jar)).productIds).toEqual([String(a.productId)]);

    const back = await change(jar, "post", `/cart/saved/${idA}/move`, {
      qty: 3,
    });
    expect(linesOf(back)[0]).toMatchObject({ offerId: idA, qty: 3 });
    expect(back.saved).toEqual([]);
    expect((await favorites(jar)).productIds).toEqual([]);
  });

  it("keeps a product that was a favorite before", async () => {
    const { id } = await favorites(jar);
    await request(app)
      .put(`/api/v1/lists/${id}/items/${String(a.productId)}`)
      .set("Origin", APP_ORIGIN)
      .set("Cookie", cookieHeader(jar))
      .set("X-CSRF-Token", jar.csrf_token)
      .expect(204);
    await add(jar, idA);
    await change(jar, "post", `/cart/items/${idA}/save`);
    await change(jar, "post", `/cart/saved/${idA}/move`, { qty: 1 });
    expect((await favorites(jar)).productIds).toEqual([String(a.productId)]);
  });

  it("leaves a sold-out item saved", async () => {
    await add(jar, idA);
    await change(jar, "post", `/cart/items/${idA}/save`);
    await Offer.updateOne({ _id: a._id }, { stock: 0 });
    await send(jar, "post", `/cart/saved/${idA}/move`, { qty: 1 }).expect(409);
    expect((await read(jar)).saved[0]).toMatchObject({
      offerId: idA,
      stock: 0,
    });
    await send(jar, "post", `/cart/items/${idB}/save`).expect(404);
  });
});
