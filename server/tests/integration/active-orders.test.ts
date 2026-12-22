import { Types } from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import { Order } from "../../src/modules/orders/order.model.js";
import { Shipment } from "../../src/modules/orders/shipment.model.js";
import { Store } from "../../src/modules/stores/store.model.js";
import { cookieHeader, createUser, signIn, type Jar } from "../helpers/auth.js";
import { useTestDb } from "../helpers/db.js";
import { APP_ORIGIN } from "../setup.js";

useTestDb();
const app = createApp();

const getActive = (jar: Partial<Jar>, locale = "en") =>
  request(app)
    .get("/api/v1/me/active-orders")
    .set("Origin", APP_ORIGIN)
    .set("Accept-Language", locale)
    .set("Cookie", cookieHeader(jar));

const at = (h: number) => new Date(Date.UTC(2026, 11, 20, h));
const item = (en: string) => ({
  title: { en, fa: `${en} (fa)` },
  image: `https://img.test/${en}.png`,
});

let jar: Jar;
let userId: Types.ObjectId;
beforeEach(async () => {
  userId = (await createUser())._id;
  jar = await signIn(app);
});

describe("GET /api/v1/me/active-orders", () => {
  it("is empty for a new buyer", async () => {
    const res = await getActive(jar).expect(200);
    expect(res.body).toEqual({ data: [] });
  });

  it("lists the caller's paid orders, newest first, with each shipment's status", async () => {
    const storeId = new Types.ObjectId();
    await Store.collection.insertOne({ _id: storeId, name: "TechHub" });
    const older = new Types.ObjectId();
    const newer = new Types.ObjectId();
    // Shape-only rows: the list reads only these fields (number is unique).
    await Order.collection.insertMany([
      { _id: older, userId, status: "paid", number: "VD-1", createdAt: at(1) },
      { _id: newer, userId, status: "paid", number: "VD-2", createdAt: at(5) },
      { userId, status: "completed", number: "VD-3", createdAt: at(6) },
      { userId, status: "pending_payment", number: "VD-4", createdAt: at(7) },
      {
        userId: new Types.ObjectId(),
        status: "paid",
        number: "VD-5",
        createdAt: at(8),
      },
    ]);
    await Shipment.collection.insertMany([
      {
        orderId: older,
        storeId,
        status: "sending",
        items: [item("Phone"), item("Case")],
        history: [
          { status: "paid", at: at(1) },
          { status: "checking", at: at(2) },
          { status: "sending", at: at(3) },
        ],
        tracking: { number: "VX123", carrier: "Vendora Express" },
      },
      {
        orderId: newer,
        storeId,
        status: "checking",
        items: [item("Laptop")],
        history: [
          { status: "paid", at: at(5) },
          { status: "checking", at: at(6) },
        ],
        tracking: { number: "VX999", carrier: "Vendora Express" },
      },
    ]);

    const res = await getActive(jar, "fa").expect(200);
    const orders = (
      res.body as {
        data: { number: string; shipments: Record<string, unknown>[] }[];
      }
    ).data;
    expect(orders.map((o) => o.number)).toEqual(["VD-2", "VD-1"]);
    expect(orders[1]!.shipments).toEqual([
      expect.objectContaining({
        store: { name: "TechHub" },
        status: "sending",
        since: at(3).toISOString(),
        item: { title: "Phone (fa)", image: "https://img.test/Phone.png" },
        itemCount: 2,
        trackingNumber: "VX123",
      }),
    ]);
    // Tracking shows only once it is on its way.
    expect(orders[0]!.shipments[0]).toMatchObject({
      status: "checking",
      trackingNumber: null,
    });
  });

  it("needs a session", async () => {
    await getActive({}).expect(401);
  });
});
