import mongoose from "mongoose";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { insertDemoData } from "../../seed/demo.js";
import { payments } from "../../src/lib/drivers/payment.js";
import { DiscountCode } from "../../src/modules/discounts/discount-code.model.js";
import { Redemption } from "../../src/modules/discounts/redemption.model.js";
import { Order } from "../../src/modules/orders/order.model.js";
import type { OrderDetail } from "../../src/modules/orders/order.types.js";
import { Shipment } from "../../src/modules/orders/shipment.model.js";
import {
  a,
  add,
  b,
  buyer,
  data,
  orderIn,
  pay,
  send,
  type Buyer,
} from "../helpers/checkout.js";
import { useTestDb } from "../helpers/db.js";

useTestDb();
afterEach(() => vi.restoreAllMocks());
let me: Buyer;
let id: string;
beforeEach(async () => {
  await insertDemoData(mongoose.connection.db!, data, { priceHistory: false });
  await DiscountCode.create({
    code: "TEST10",
    type: "percent",
    value: 10,
    startsAt: new Date(Date.now() - 60_000),
    endsAt: new Date(Date.now() + 60 * 60_000),
  });
  me = await buyer();
  await add(me.jar, a);
  // A card order that waits for payment.
  id = orderIn(await pay(me, await add(me.jar, b)).expect(201)).id;
});

const unpaid = () =>
  vi
    .spyOn(payments(), "retrieveIntent")
    .mockImplementation((intentId) =>
      Promise.resolve({ id: intentId, amount: 0, status: "requires_payment" }),
    );
const detail = async (jar = me.jar) =>
  (
    (await send(jar, "get", `/orders/${id}`, {}).expect(200)).body as {
      data: { order: OrderDetail };
    }
  ).data.order;
const errorCode = (res: { body: unknown }) =>
  (res.body as { error: { code: string } }).error.code;
const shares = async () =>
  (await Shipment.find({ orderId: id }).lean()).reduce(
    (sum, s) => sum + s.platformDiscount + s.sellerDiscount,
    0,
  );

describe("a code on an unpaid order", () => {
  it("puts one on, holding its use, and takes it off again", async () => {
    unpaid();
    const url = `/orders/${id}/discount`;
    const page = (await Order.findById(id).lean())!.payment.intentId;
    await send(me.jar, "put", url, { code: " test10 " }).expect(204);
    const order = await detail();
    const off = Math.round(order.totals.itemsSubtotal * 0.1);
    expect(order).toMatchObject({
      status: "pending_payment",
      discountCode: "TEST10",
      totals: {
        discount: off,
        total: order.totals.itemsSubtotal + order.totals.shipping - off,
      },
    });
    expect(await shares()).toBe(off);
    // The old page asked for the old total: the next Pay makes a new one.
    expect((await Order.findById(id).lean())!.payment.intentId).not.toBe(page);
    expect(await Redemption.countDocuments({ orderId: id })).toBe(1);
    expect(
      (await DiscountCode.findOne({ code: "TEST10" }).lean())!.usedCount,
    ).toBe(1);

    // The same code again changes nothing.
    await send(me.jar, "put", url, { code: "TEST10" }).expect(204);
    expect(await Redemption.countDocuments({ orderId: id })).toBe(1);

    await send(me.jar, "delete", url, {}).expect(204);
    expect(await detail()).toMatchObject({
      discountCode: null,
      totals: {
        discount: 0,
        total: order.totals.itemsSubtotal + order.totals.shipping,
      },
    });
    expect(await shares()).toBe(0);
    expect(await Redemption.countDocuments({ orderId: id })).toBe(0);
    expect(
      (await DiscountCode.findOne({ code: "TEST10" }).lean())!.usedCount,
    ).toBe(0);
  });

  it("says why a code can't be used, and is the buyer's own", async () => {
    unpaid();
    const url = `/orders/${id}/discount`;
    const res = await send(me.jar, "put", url, { code: "NOPE" }).expect(409);
    expect(errorCode(res)).toBe("CODE_NOT_FOUND");
    const other = await buyer("other@example.com");
    await send(other.jar, "put", url, { code: "TEST10" }).expect(404);
    expect((await detail()).discountCode).toBeNull();
  });

  it("leaves an order alone once its page took the payment", async () => {
    // The test gateway's pages are paid at once.
    const res = await send(me.jar, "put", `/orders/${id}/discount`, {
      code: "TEST10",
    }).expect(409);
    expect(errorCode(res)).toBe("PAYMENT_STARTED");
    expect(await detail()).toMatchObject({
      status: "paid",
      discountCode: null,
    });
    await send(me.jar, "put", `/orders/${id}/discount`, {
      code: "TEST10",
    }).expect(409);
  });
});
