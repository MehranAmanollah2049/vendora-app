import { Types } from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import { Offer } from "../../src/modules/catalog/offer.model.js";
import { Product } from "../../src/modules/catalog/product.model.js";
import { Order } from "../../src/modules/orders/order.model.js";
import { Shipment } from "../../src/modules/orders/shipment.model.js";
import { Store } from "../../src/modules/stores/store.model.js";
import { User } from "../../src/modules/users/user.model.js";
import type {
  SellerDashboard,
  SellerSummary,
} from "../../src/modules/seller/seller.types.js";
import { Account } from "../../src/modules/wallet/account.model.js";
import { cookieHeader, createUser, signIn, type Jar } from "../helpers/auth.js";
import { useTestDb } from "../helpers/db.js";
import { APP_ORIGIN } from "../setup.js";

useTestDb();
const app = createApp();

const get = (jar: Partial<Jar>, path: string) =>
  request(app)
    .get(`/api/v1${path}`)
    .set("Origin", APP_ORIGIN)
    .set("Cookie", cookieHeader(jar));

const dashboard = async (query = "") =>
  (
    (await get(jar, `/seller/dashboard${query}`).expect(200)).body as {
      data: SellerDashboard;
    }
  ).data;
const summary = async () =>
  (
    (await get(jar, "/seller/summary").expect(200)).body as {
      data: SellerSummary;
    }
  ).data;

const DAY = 86_400_000;
const daysAgo = (n: number) => new Date(Date.now() - n * DAY);

let jar: Jar;
let storeId: Types.ObjectId;
beforeEach(async () => {
  const user = await createUser();
  storeId = new Types.ObjectId();
  await Store.collection.insertOne({
    _id: storeId,
    name: "TechHub",
    slug: "techhub",
    status: "active",
    rating: { avg: 4.6, count: 12 },
    createdAt: daysAgo(90),
  });
  await User.updateOne({ _id: user._id }, { storeId });
  jar = await signIn(app);
});

/** A shape-only shipment of this store: the dashboard reads these fields. */
const shipment = (
  status: string,
  createdAt: Date,
  subtotal: number,
  orderId = new Types.ObjectId(),
  store = storeId,
) => ({
  orderId,
  storeId: store,
  status,
  createdAt,
  subtotal,
  sellerDiscount: 0,
  sellerNet: Math.round(subtotal * 0.95),
  items: [{ title: { en: "Headphones" }, image: "https://img.test/h.png" }],
});

describe("seller routes", () => {
  it("need a session and a store", async () => {
    await get({}, "/seller/dashboard").expect(401);
    await User.updateMany({}, { storeId: null });
    const res = await get(jar, "/seller/dashboard").expect(403);
    expect((res.body as { error: { code: string } }).error.code).toBe(
      "FORBIDDEN",
    );
    await get(jar, "/seller/summary").expect(403);
  });

  it("reject an unknown period", async () => {
    await get(jar, "/seller/dashboard?days=14").expect(422);
    await get(jar, "/seller/dashboard?from=1").expect(422);
  });
});

describe("GET /api/v1/seller/summary", () => {
  it("shows the store, its balance and the badges", async () => {
    await Account.create({
      owner: `store:${storeId.toHexString()}`,
      available: 12_000,
      pending: 3_400,
    });
    await Shipment.collection.insertMany([
      shipment("paid", daysAgo(1), 1000),
      shipment("delivered", daysAgo(2), 1000),
    ]);
    expect(await summary()).toMatchObject({
      store: { name: "TechHub", slug: "techhub", logo: null },
      balance: { available: 12_000, pending: 3_400 },
      badges: { shipments: 1, offers: 0, products: 0 },
    });
  });
});

describe("GET /api/v1/seller/dashboard", () => {
  it("gives a new store honest zeros and the checklist", async () => {
    const data = await dashboard("?days=7");
    expect(data.kpis).toEqual({
      sales: 0,
      previousSales: 0,
      net: 0,
      pending: 0,
      activeShipments: 0,
      orders: 0,
      rating: { avg: 4.6, count: 12 },
    });
    expect(data.chart).toHaveLength(7);
    expect(data.chart.every((d) => d.sales === 0)).toBe(true);
    expect(data.checklist).toEqual({ storePage: false, code: false });
    expect(data.lowStock).toEqual([]);
    expect(data.latest).toEqual([]);
  });

  it("sums this store's sales by day, against the period before", async () => {
    const orderId = new Types.ObjectId();
    await Order.collection.insertOne({ _id: orderId, number: "VD-77" });
    await Shipment.collection.insertMany([
      shipment("delivered", daysAgo(0), 2000, orderId),
      shipment("sending", daysAgo(3), 1000),
      shipment("paid", daysAgo(3), 500),
      // Not sales: cancelled, unpaid, too old, another store.
      shipment("cancelled", daysAgo(1), 9000),
      shipment("awaiting_payment", daysAgo(1), 9000),
      shipment("delivered", daysAgo(10), 700),
      shipment("delivered", daysAgo(1), 9000, undefined, new Types.ObjectId()),
    ]);

    const { kpis, chart, latest, checklist } = await dashboard("?days=7");
    expect(kpis).toMatchObject({
      sales: 3500,
      previousSales: 700,
      net: 1900 + 950 + 475,
      orders: 3,
      activeShipments: 2,
    });
    expect(chart.at(-1)).toMatchObject({ sales: 2000, orders: 1 });
    expect(chart.at(-4)).toMatchObject({ sales: 1500, orders: 2 });
    // Newest first, without the unpaid one and the other store's.
    expect(latest).toHaveLength(5);
    expect(latest[0]).toMatchObject({
      orderNumber: "VD-77",
      title: "Headphones",
      status: "delivered",
      sellerNet: 1900,
    });
    expect(checklist).toBeNull();

    const month = await dashboard();
    expect(month.days).toBe(30);
    expect(month.kpis.sales).toBe(4200);
  });

  it("lists active offers with 3 or fewer units left, fewest first", async () => {
    const productId = new Types.ObjectId();
    await Product.collection.insertOne({
      _id: productId,
      title: { en: "Studio Monitor" },
      images: [{ url: "https://img.test/m.png" }],
      variantAxes: [],
      categoryId: new Types.ObjectId(),
    });
    const offer = (stock: number, reserved = 0, status = "active") => ({
      storeId,
      productId,
      variantId: new Types.ObjectId(),
      price: 1000,
      stock,
      reserved,
      status,
    });
    await Offer.collection.insertMany([
      offer(3),
      offer(5, 5),
      offer(9),
      offer(1, 0, "paused"),
      { ...offer(0), storeId: new Types.ObjectId() },
    ]);

    const data = await dashboard();
    expect(data.lowStock.map((o) => o.stock)).toEqual([0, 3]);
    expect(data.lowStock[0]).toMatchObject({
      title: "Studio Monitor",
      image: "https://img.test/m.png",
      variant: { label: "", hex: null },
    });
    // It sells something: no checklist.
    expect(data.checklist).toBeNull();
    expect((await summary()).badges.offers).toBe(2);
  });
});
