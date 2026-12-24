import { Types } from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import type {
  AdminDashboard,
  AdminSummary,
} from "../../src/modules/admin/admin.types.js";
import { Product } from "../../src/modules/catalog/product.model.js";
import { Shipment } from "../../src/modules/orders/shipment.model.js";
import { Question } from "../../src/modules/questions/question.model.js";
import { Request } from "../../src/modules/requests/request.model.js";
import { Review } from "../../src/modules/reviews/review.model.js";
import { Store } from "../../src/modules/stores/store.model.js";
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
const data = async <T>(path: string) =>
  ((await get(jar, path).expect(200)).body as { data: T }).data;

const DAY = 86_400_000;
const daysAgo = (n: number) => new Date(Date.now() - n * DAY);

let jar: Jar;
const vendora = new Types.ObjectId();
const shop = new Types.ObjectId();
beforeEach(async () => {
  await createUser({ role: "admin" });
  jar = await signIn(app);
  await Store.collection.insertMany([
    {
      _id: vendora,
      name: "Vendora",
      slug: "vendora",
      isPlatform: true,
      status: "active",
      createdAt: daysAgo(400),
    },
    {
      _id: shop,
      name: "TechHub",
      slug: "techhub",
      isPlatform: false,
      status: "active",
      createdAt: daysAgo(2),
    },
  ]);
});

/** The fields the dashboard reads. */
const shipment = (
  storeId: Types.ObjectId,
  status: string,
  createdAt: Date,
  subtotal: number,
  orderId = new Types.ObjectId(),
) => ({
  orderId,
  storeId,
  status,
  createdAt,
  subtotal,
  sellerDiscount: 0,
  platformDiscount: 100,
  shippingFee: 500,
  commission: storeId === vendora ? 0 : subtotal * 0.05,
});

describe("admin routes", () => {
  it("need an admin", async () => {
    await get({}, "/admin/dashboard").expect(401);
    await createUser({ email: "buyer@example.com" });
    const buyer = await signIn(app, "buyer@example.com");
    await get(buyer, "/admin/dashboard").expect(403);
    await get(buyer, "/admin/summary").expect(403);
    await get(jar, "/admin/dashboard?days=14").expect(422);
  });
});

describe("GET /api/v1/admin/summary", () => {
  it("counts every waiting queue and its oldest item", async () => {
    await Request.collection.insertMany([
      { status: "pending", createdAt: daysAgo(1) },
      { status: "approved", createdAt: daysAgo(3) },
    ]);
    await Product.collection.insertOne({
      status: "pending",
      createdAt: daysAgo(2),
    });
    await Review.collection.insertOne({
      status: "pending",
      createdAt: daysAgo(4),
    });
    await Question.collection.insertOne({
      status: "pending",
      createdAt: daysAgo(1),
    });

    const { autoProcess, waiting } = await data<AdminSummary>("/admin/summary");
    expect(autoProcess).toEqual({ enabled: true, intervalSec: 10 });
    expect(waiting.requests.count).toBe(1);
    expect(waiting.products.count).toBe(1);
    expect(waiting.suggestions).toEqual({ count: 0, oldest: null, next: null });
    expect(waiting.moderation.count).toBe(2);
    expect(Date.parse(waiting.moderation.oldest!)).toBeLessThan(
      daysAgo(3.9).getTime(),
    );
  });
});

describe("GET /api/v1/admin/dashboard", () => {
  it("reads zeros on a fresh install", async () => {
    const d = await data<AdminDashboard>("/admin/dashboard?days=7");
    expect(d.kpis).toMatchObject({ gmv: 0, revenue: 0, orders: 0 });
    expect(d.chart).toHaveLength(7);
    expect(d.topStores).toEqual([]);
    expect(d.commissionRate).toBe(0.05);
  });

  it("sums every store's sales, revenue and the top stores", async () => {
    const orderId = new Types.ObjectId();
    await Shipment.collection.insertMany([
      // One order from two stores.
      shipment(shop, "delivered", daysAgo(0), 2000, orderId),
      shipment(vendora, "paid", daysAgo(0), 1000, orderId),
      shipment(shop, "sending", daysAgo(3), 4000),
      // Not sales: cancelled, unpaid, the period before.
      shipment(shop, "cancelled", daysAgo(1), 9000),
      shipment(shop, "awaiting_payment", daysAgo(1), 9000),
      shipment(shop, "delivered", daysAgo(10), 700),
    ]);

    const d = await data<AdminDashboard>("/admin/dashboard?days=7");
    expect(d.kpis).toMatchObject({
      gmv: 7000,
      previousGmv: 700,
      commissions: 300,
      orders: 2,
      newUsers: 1,
      newSellers: 1,
    });
    expect(d.revenue).toEqual({
      commissions: 300,
      vendoraSales: 1000,
      shipping: 1500,
      platformDiscounts: 300,
    });
    expect(d.kpis.revenue).toBe(300 + 1000 + 1500 - 300);
    expect(d.chart.at(-1)).toMatchObject({ sales: 3000, orders: 1 });
    expect(d.topStores.map((s) => [s.name, s.sales, s.commission])).toEqual([
      ["TechHub", 6000, 300],
      ["Vendora", 1000, 0],
    ]);
  });
});
