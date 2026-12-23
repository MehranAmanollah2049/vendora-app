import mongoose, { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { insertDemoData } from "../../seed/demo.js";
import { payments } from "../../src/lib/drivers/payment.js";
import { Order } from "../../src/modules/orders/order.model.js";
import { closeUnpaidOrder } from "../../src/modules/orders/order.service.js";
import type {
  CheckoutResult,
  OrderCard,
  OrderCounts,
} from "../../src/modules/orders/order.types.js";
import { Shipment } from "../../src/modules/orders/shipment.model.js";
import {
  a,
  add,
  buyer,
  data,
  orderIn,
  pay,
  send,
  type Buyer,
} from "../helpers/checkout.js";
import { useTestDb } from "../helpers/db.js";
import { APP_ORIGIN } from "../setup.js";

useTestDb();
let me: Buyer;
beforeEach(async () => {
  await insertDemoData(mongoose.connection.db!, data, { priceHistory: false });
  me = await buyer();
});

type Page = {
  data: OrderCard[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    counts: OrderCounts;
  };
};
const list = async (query: string, jar = me.jar) =>
  (
    await send(jar, "get", `/me/orders?${query}`, {})
      .set("Accept-Language", "en")
      .expect(200)
  ).body as Page;

const at = (day: number) => new Date(Date.UTC(2026, 11, day));
/** Shape-only orders: the list reads only these fields. */
async function insertOrders(
  rows: [number: string, status: string, day: number][],
  userId = me.user._id,
) {
  await Order.collection.insertMany(
    rows.map(([number, status, day]) => ({
      userId,
      number,
      status,
      createdAt: at(day),
      expiresAt: at(day),
      totals: { total: 100 },
      payment: { method: "wallet", status: "paid", paidAt: at(day) },
    })),
  );
}

describe("GET /api/v1/me/orders", () => {
  it("lists each tab's orders, newest first, with every tab's count", async () => {
    await insertOrders([
      ["T-26-000001", "paid", 1],
      ["T-26-000002", "paid", 3],
      ["T-26-000003", "pending_payment", 4],
      ["T-26-000004", "completed", 5],
      ["T-26-000005", "cancelled", 6],
      ["T-26-000006", "expired", 7],
    ]);
    await insertOrders([["T-26-000007", "paid", 8]], new Types.ObjectId());

    const counts = { active: 2, unpaid: 1, delivered: 1, cancelled: 2 };
    const active = await list("");
    expect(active.data.map((o) => o.number)).toEqual([
      "T-26-000002",
      "T-26-000001",
    ]);
    expect(active.meta).toEqual({
      page: 1,
      limit: 20,
      total: 2,
      totalPages: 1,
      counts,
    });
    const numbers = async (tab: string) =>
      (await list(`tab=${tab}`)).data.map((o) => o.number);
    expect(await numbers("unpaid")).toEqual(["T-26-000003"]);
    expect(await numbers("delivered")).toEqual(["T-26-000004"]);
    expect(await numbers("cancelled")).toEqual(["T-26-000006", "T-26-000005"]);
  });

  it("finds orders by part of their number, whatever else is typed", async () => {
    await insertOrders([
      ["T-26-000101", "paid", 1],
      ["T-26-000202", "paid", 2],
    ]);
    const found = await list("q=t-26-0001");
    expect(found.data.map((o) => o.number)).toEqual(["T-26-000101"]);
    // The tabs still count everything.
    expect(found.meta.counts.active).toBe(2);
    expect((await list("q=%23202.*")).data.map((o) => o.number)).toEqual([
      "T-26-000202",
    ]);
  });

  it("pages by 20", async () => {
    await insertOrders(
      Array.from({ length: 23 }, (_, i) => [
        `T-26-${String(i).padStart(6, "0")}`,
        "paid",
        i + 1,
      ]),
    );
    const second = await list("page=2");
    expect(second.data.map((o) => o.number)).toEqual([
      "T-26-000002",
      "T-26-000001",
      "T-26-000000",
    ]);
    expect(second.meta).toMatchObject({ page: 2, total: 23, totalPages: 2 });
  });

  it("shows each shipment's status and the first items", async () => {
    const { id } = orderIn(await pay(me, await add(me.jar, a, 2)));
    const [card] = (await list("tab=unpaid")).data;
    const shipment = (await Shipment.findOne({ orderId: id }).lean())!;
    expect(card).toMatchObject({
      id,
      status: "pending_payment",
      paymentMethod: "gateway",
      paidAt: null,
      shipments: [
        {
          id: shipment._id.toHexString(),
          store: { name: "Vendora" },
          status: "awaiting_payment",
        },
      ],
      items: [
        {
          title: shipment.items[0]!.title.en,
          qty: 2,
          product: {
            id: a.productId.toHexString(),
            slug: data.products.find((p) => p._id.equals(a.productId))!.slug,
          },
        },
      ],
    });
  });

  it("refuses an unknown tab or page", async () => {
    await send(me.jar, "get", "/me/orders?tab=all", {}).expect(422);
    await send(me.jar, "get", "/me/orders?page=0", {}).expect(422);
  });

  it("needs a session", async () => {
    await send(
      { csrf_token: "" } as Buyer["jar"],
      "get",
      "/me/orders",
      {},
    ).expect(401);
  });
});

describe("POST /api/v1/orders/:id/payment/retry", () => {
  const retry = (id: string, jar = me.jar) =>
    send(jar, "post", `/orders/${id}/payment/retry`, {});
  const result = (res: { body: unknown }) =>
    (res.body as { data: CheckoutResult }).data;
  const unpaidOrder = async () => {
    const { id } = orderIn(await pay(me, await add(me.jar, a)));
    const { intentId } = (await Order.findById(id).lean())!.payment;
    return { id, intentId: intentId! };
  };

  it("is only for the buyer's own orders", async () => {
    const { id } = await unpaidOrder();
    const other = await buyer("other@example.com");
    await retry(id, other.jar).expect(404);
  });

  it("leads to the same payment while it can still be paid", async () => {
    const { id, intentId } = await unpaidOrder();
    const retrieve = vi.spyOn(payments(), "retrieveIntent").mockResolvedValue({
      id: intentId,
      amount: 0,
      status: "requires_payment",
    });
    const res = result(await retry(id).expect(200));
    retrieve.mockRestore();
    expect(res.order.status).toBe("pending_payment");
    expect(res.paymentUrl).toBe(`${APP_ORIGIN}/checkout/result?order=${id}`);
    expect((await Order.findById(id).lean())!.payment.intentId).toBe(intentId);
  });

  it("makes a new payment when the provider gave up on the old one", async () => {
    const { id, intentId } = await unpaidOrder();
    const retrieve = vi
      .spyOn(payments(), "retrieveIntent")
      .mockResolvedValueOnce({ id: intentId, amount: 0, status: "canceled" });
    const res = result(await retry(id).expect(200));
    retrieve.mockRestore();
    expect(res.paymentUrl).toBeDefined();
    const now = (await Order.findById(id).lean())!.payment.intentId;
    expect(now).toBeDefined();
    expect(now).not.toBe(intentId);
  });

  it("pays an order that was paid on the page unheard of", async () => {
    // The fake provider's payments succeed at once.
    const { id } = await unpaidOrder();
    const res = result(await retry(id).expect(200));
    expect(res.order.status).toBe("paid");
    expect(res.paymentUrl).toBeUndefined();
  });

  it("has no page for an order that is over", async () => {
    const { id } = await unpaidOrder();
    await closeUnpaidOrder(id, "expired");
    const res = result(await retry(id).expect(200));
    expect(res.order.status).toBe("expired");
    expect(res.paymentUrl).toBeUndefined();
  });
});
