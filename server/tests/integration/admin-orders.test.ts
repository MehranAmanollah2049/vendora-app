import mongoose from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { insertDemoData } from "../../seed/demo.js";
import { inTransaction } from "../../src/lib/after-commit.js";
import { settleAfterResponse } from "../../src/lib/after-response.js";
import type {
  AdminOrder,
  AdminOrderRow,
  AdminShipmentRow,
} from "../../src/modules/admin/admin.types.js";
import type { SellerShipment } from "../../src/modules/seller/seller.types.js";
import { postToWallet } from "../../src/modules/wallet/ledger.service.js";
import { createUser, signIn, type Jar } from "../helpers/auth.js";
import {
  a,
  add,
  app,
  b,
  buyer,
  data,
  orderIn,
  pay,
  send,
  vendora,
  type Buyer,
} from "../helpers/checkout.js";
import { useTestDb } from "../helpers/db.js";
import { APP_ORIGIN } from "../setup.js";

useTestDb();
let me: Buyer;
let admin: Jar;
beforeEach(async () => {
  await insertDemoData(mongoose.connection.db!, data, { priceHistory: false });
  me = await buyer();
  await createUser({ email: "admin@example.com", role: "admin" });
  admin = await signIn(app, "admin@example.com");
});

/** A paid wallet order with a shipment from Vendora (`a`) and one from
 * another store (`b`). */
async function paidOrder() {
  await inTransaction((session) =>
    postToWallet(session, me.user._id, {
      amount: 10_000_000,
      kind: "deposit",
      ref: {},
    }),
  );
  await add(me.jar, a);
  const cart = await add(me.jar, b);
  const { id, number } = orderIn(
    await pay(me, cart, { paymentMethod: "wallet" }).expect(201),
  );
  await settleAfterResponse();
  return { id, number };
}

const body = <T>(res: { body: unknown }) => (res.body as { data: T }).data;
const get = <T>(path: string) =>
  send(admin, "get", path, {})
    .expect(200)
    .then((res) => body<T>(res));

describe("admin orders", () => {
  it("need an admin", async () => {
    await request(app)
      .get("/api/v1/admin/orders")
      .set("Origin", APP_ORIGIN)
      .expect(401);
    await send(me.jar, "get", "/admin/orders", {}).expect(403);
    await send(me.jar, "get", "/admin/shipments", {}).expect(403);
    await send(me.jar, "get", "/admin/vendora/shipments", {}).expect(403);
  });

  it("lists every order and shipment, searchable", async () => {
    const { id, number } = await paidOrder();
    const orders = await get<AdminOrderRow[]>("/admin/orders");
    expect(orders[0]).toMatchObject({
      id,
      number,
      status: "paid",
      paymentMethod: "wallet",
      buyer: { name: "Test Person", city: "Erbil" },
    });
    expect(orders[0]!.stores).toHaveLength(2);
    expect(await get(`/admin/orders?q=${number}`)).toHaveLength(1);
    expect(await get("/admin/orders?q=test%20pers")).toHaveLength(1);
    expect(await get("/admin/orders?q=nobody(")).toHaveLength(0);
    expect(await get(`/admin/orders?q=${number}&status=paid`)).toHaveLength(1);
    expect(await get(`/admin/orders?q=${number}&status=refunded`)).toHaveLength(
      0,
    );
    await send(admin, "get", "/admin/orders?status=completed", {}).expect(422);
    expect(await get(`/admin/shipments?q=${number}&status=paid`)).toHaveLength(
      2,
    );
    expect(
      await get(`/admin/shipments?q=${number}&status=delivered`),
    ).toHaveLength(0);

    const res = await send(
      admin,
      "get",
      `/admin/shipments?store=${String(vendora._id)}&q=${number}`,
      {},
    ).expect(200);
    const ships = body<AdminShipmentRow[]>(res);
    expect(ships).toHaveLength(1);
    expect(ships[0]).toMatchObject({
      orderId: id,
      status: "paid",
      store: { isPlatform: true },
    });
    const meta = (res.body as { meta: { counts: object; stores: unknown[] } })
      .meta;
    expect(meta.counts).toEqual({
      orders: expect.any(Number) as number,
      shipments: expect.any(Number) as number,
    });
    expect(meta.stores.length).toBeGreaterThan(1);
    await send(admin, "get", "/admin/shipments?store=x", {}).expect(422);
  });

  it("shows one order read-only, with the commission", async () => {
    const { id } = await paidOrder();
    const order = await get<AdminOrder>(`/admin/orders/${id}`);
    expect(order.buyer.name).toBe("Test Person");
    expect(order.shipments).toHaveLength(2);
    expect(order.commission).toBe(
      order.shipments.reduce((sum, s) => sum + s.commission, 0),
    );
    expect(order).not.toHaveProperty("paymentUrl");
    await send(
      admin,
      "get",
      `/admin/orders/${new mongoose.Types.ObjectId().toHexString()}`,
      {},
    ).expect(404);
  });
});

describe("Vendora shipments", () => {
  it("an admin ships Vendora's shipment like a seller does", async () => {
    const { id } = await paidOrder();
    const order = await get<AdminOrder>(`/admin/orders/${id}`);
    const ours = order.shipments.find((s) => s.store.isPlatform)!;
    const theirs = order.shipments.find((s) => !s.store.isPlatform)!;
    const path = `/admin/vendora/shipments/${ours.id}`;

    const step = (status: string, trackingNumber?: string) =>
      send(admin, "post", `${path}/status`, {
        status,
        ...(trackingNumber && { trackingNumber }),
      });
    await step("checking").expect(200);
    await step("sending").expect(422);
    await step("sending", "vx-123456").expect(200);
    const done = body<SellerShipment>(await step("delivered").expect(200));
    expect(done.status).toBe("delivered");
    expect(done.tracking?.number).toBe("VX-123456");

    // Another store's shipment stays theirs.
    await send(admin, "post", `/admin/vendora/shipments/${theirs.id}/status`, {
      status: "checking",
    }).expect(404);
    const after = await get<AdminOrder>(`/admin/orders/${id}`);
    expect(after.shipments.find((s) => s.id === theirs.id)!.status).toBe(
      "paid",
    );
  });
});
