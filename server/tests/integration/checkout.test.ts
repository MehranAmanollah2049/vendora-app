import { randomUUID } from "node:crypto";

import mongoose from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { insertDemoData } from "../../seed/demo.js";
import { settleAfterResponse } from "../../src/lib/after-response.js";
import { jobs } from "../../src/lib/drivers/jobs.js";
import { payments } from "../../src/lib/drivers/payment.js";
import type { PublicCart } from "../../src/modules/cart/cart.types.js";
import { dealOffers } from "../../src/modules/catalog/deal.service.js";
import { Offer } from "../../src/modules/catalog/offer.model.js";
import { cardOffers } from "../../src/modules/catalog/product-card.service.js";
import { productDetail } from "../../src/modules/catalog/product-detail.service.js";
import { Product } from "../../src/modules/catalog/product.model.js";
import { Order } from "../../src/modules/orders/order.model.js";
import {
  closeUnpaidOrder,
  resumeExpiries,
} from "../../src/modules/orders/order.service.js";
import { Shipment } from "../../src/modules/orders/shipment.model.js";
import { cookieHeader } from "../helpers/auth.js";
import {
  a,
  add,
  app,
  b,
  buyer,
  data,
  held,
  orderIn,
  pay,
  vendora,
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

describe("POST /checkout", () => {
  it("makes an unpaid order with a shipment per store and holds the stock", async () => {
    await add(me.jar, a, 2);
    const cart = await add(me.jar, b);
    const publish = vi.spyOn(jobs(), "publish");
    const order = orderIn(await pay(me, cart).expect(201));
    await settleAfterResponse();

    expect(order).toMatchObject({
      status: "pending_payment",
      total: cart.totals.total,
    });
    expect(order.number).toMatch(/^VD-\d\d-\d{6}$/);
    const minutes = (new Date(order.expiresAt).getTime() - Date.now()) / 60_000;
    expect(Math.round(minutes)).toBe(15);
    expect(publish).toHaveBeenCalledWith(
      "expire-order",
      { orderId: order.id },
      expect.closeTo(900, -1),
    );
    publish.mockRestore();

    const saved = (await Order.findById(order.id).lean())!;
    expect(saved.address).toMatchObject({ city: "Erbil", postalCode: "44001" });
    const { itemsSubtotal, shipping, total } = saved.totals;
    expect(itemsSubtotal).toBe(2 * a.price + b.price);
    expect(itemsSubtotal + shipping).toBe(total);

    const shipments = await Shipment.find({ orderId: order.id }).lean();
    expect(shipments).toHaveLength(2);
    const [own, sold] = [vendora._id, b.storeId].map((id) =>
      shipments.find((s) => s.storeId.equals(id))!,
    );
    expect(own).toMatchObject({
      status: "awaiting_payment",
      subtotal: 2 * a.price,
      commission: 0,
      sellerNet: 2 * a.price,
    });
    expect(own!.items[0]).toMatchObject({ unitPrice: a.price, qty: 2 });
    const commission = Math.round(b.price * 0.05);
    expect(sold).toMatchObject({ commission, sellerNet: b.price - commission });

    expect([await held(a), await held(b)]).toEqual([2, 1]);
    // Everyone else sees only what is left.
    const detail = await productDetail(String(a.productId), "en");
    const offers = "variants" in detail ? detail.variants : [];
    expect(
      offers.flatMap((v) => v.offers).find((o) => o.id === String(a._id))!
        .stock,
    ).toBe(a.stock - 2);
  });

  it("answers a repeated key with the same order, also at the same moment", async () => {
    const cart = await add(me.jar, a, 10);
    await Offer.updateOne({ _id: a._id }, { stock: 10 });
    const key = randomUUID();
    // Still waiting for the card.
    vi.spyOn(payments(), "retrieveIntent").mockImplementation((id) =>
      Promise.resolve({ id, amount: 0, status: "requires_payment" }),
    );
    const twins = await Promise.all([1, 2].map(() => pay(me, cart, { key })));
    const again = await pay(me, cart, { key });
    vi.restoreAllMocks();
    const ids = [...twins, again].map((r) => orderIn(r).id);
    expect(new Set(ids).size).toBe(1);
    expect(await held(a)).toBe(10);
  });

  it("refuses bad input and another person's address", async () => {
    const cart = await add(me.jar, a);
    await pay(me, cart, { key: "nope" }).expect(422);
    await pay(me, cart, { items: [] }).expect(422);
    await pay(me, cart, { paymentMethod: "cash" }).expect(422);
    const other = await buyer("other@example.com");
    await pay({ ...me, addressId: other.addressId }, cart).expect(404);
    await request(app)
      .post("/api/v1/checkout")
      .set("Origin", APP_ORIGIN)
      .expect(401);
    expect(await held(a)).toBe(0);
  });

  it("answers with the new cart when it isn't what the buyer saw", async () => {
    await add(me.jar, a, 2);
    const cart = await add(me.jar, b);
    await Offer.updateOne({ _id: a._id }, { stock: 1 });
    await Offer.updateOne({ _id: b._id }, { price: b.price + 1000 });
    const res = await pay(me, cart).expect(409);
    const { error } = res.body as {
      error: { code: string; details: { cart: PublicCart } };
    };
    expect(error.code).toBe("CART_CHANGED");
    expect([await held(a), await held(b)]).toEqual([0, 0]);

    // Having seen it, they can go on.
    const order = orderIn(await pay(me, error.details.cart).expect(201));
    expect(order.total).toBe(error.details.cart.totals.total);
    // The last one is held: it is sold out for everyone else.
    const [card] = await cardOffers([a.productId], vendora._id);
    expect(card!.offerId?.equals(a._id) ?? false).toBe(false);
  });

  it("leaves out what can't be bought", async () => {
    await add(me.jar, a);
    await add(me.jar, b);
    await Offer.updateOne({ _id: b._id }, { status: "paused" });
    const res = await request(app)
      .get("/api/v1/cart")
      .set("Cookie", cookieHeader(me.jar));
    const cart = (res.body as { data: PublicCart }).data;
    const { id } = orderIn(await pay(me, cart).expect(201));
    expect(await Shipment.countDocuments({ orderId: id })).toBe(1);
    expect(await held(b)).toBe(0);
  });

  it("never sells more than there is, to many at once", async () => {
    await Offer.updateOne({ _id: a._id }, { stock: 3 });
    const buyers = [me];
    for (let i = 0; i < 5; i++) buyers.push(await buyer(`b${i}@example.com`));
    const carts = await Promise.all(
      buyers.map(async (x) => {
        // Another item too: what is held for it must be given back.
        await add(x.jar, b);
        return add(x.jar, a);
      }),
    );
    const all = await Promise.all(buyers.map((x, i) => pay(x, carts[i]!)));
    expect(all.map((r) => r.status).sort()).toEqual([
      201, 201, 201, 409, 409, 409,
    ]);
    expect([await held(a), await held(b)]).toEqual([3, 3]);
    const made = all.filter((r) => r.status === 201).map(orderIn);
    expect(new Set(made.map((o) => o.number)).size).toBe(3);
  });

  it("keeps one buyer from holding stock with many unpaid orders", async () => {
    await Offer.updateOne({ _id: a._id }, { stock: 10 });
    const cart = await add(me.jar, a);
    for (let i = 0; i < 3; i++) await pay(me, cart).expect(201);
    const res = await pay(me, cart).expect(409);
    expect((res.body as { error: { code: string } }).error.code).toBe(
      "TOO_MANY_UNPAID",
    );
    expect(await held(a)).toBe(3);
  });
});

describe("an unpaid order that ends", () => {
  it.each(["expired", "cancelled"] as const)(
    "gives its stock back once when %s",
    async (status) => {
      await Offer.updateMany({ productId: a.productId }, { stock: 0 });
      await Offer.updateOne({ _id: a._id }, { stock: 2 });
      const { id } = orderIn(await pay(me, await add(me.jar, a, 2)));
      const inStock = async () =>
        (await Product.findById(a.productId).lean())!.stats.inStock;
      expect(await inStock()).toBe(false);

      const ended = await Promise.all([
        closeUnpaidOrder(id, status),
        closeUnpaidOrder(id, status),
      ]);
      expect(ended.sort()).toEqual([false, true]);
      expect(await held(a)).toBe(0);
      expect(await inStock()).toBe(true);
      expect((await Order.findById(id).lean())!).toMatchObject({
        status,
        payment: { status: "expired" },
      });
      const [shipment] = await Shipment.find({ orderId: id }).lean();
      expect(shipment!.status).toBe("cancelled");
      expect(shipment!.history.map((h) => h.status)).toEqual([
        "awaiting_payment",
        "cancelled",
      ]);
    },
  );

  it("leaves a paid one alone", async () => {
    const { id } = orderIn(await pay(me, await add(me.jar, a)));
    await Order.updateOne({ _id: id }, { status: "paid" });
    expect(await closeUnpaidOrder(id, "expired")).toBe(false);
    expect(await held(a)).toBe(1);
  });

  it("expires by itself, also after a restart", async () => {
    const { id } = orderIn(await pay(me, await add(me.jar, a)));
    await Order.updateOne({ _id: id }, { expiresAt: new Date() });
    await resumeExpiries();
    await vi.waitFor(async () => {
      expect((await Order.findById(id).lean())!.status).toBe("expired");
    });
    expect(await held(a)).toBe(0);
  });
});

describe("units sold in a sale", () => {
  const sale = async (startsAt: Date) => {
    await Offer.updateOne(
      { _id: a._id },
      {
        salePrice: Math.floor(a.price / 10),
        saleStartsAt: startsAt,
        saleEndsAt: new Date(Date.now() + 60 * 60_000),
        saleSold: 0,
        stock: 10,
      },
    );
  };
  const sold = async () => (await Offer.findById(a._id).lean())!.saleSold;

  it("counts what orders take and gives it back", async () => {
    await sale(new Date(Date.now() - 60_000));
    const { id } = orderIn(await pay(me, await add(me.jar, a, 4)).expect(201));
    expect(await sold()).toBe(4);
    const deal = (await dealOffers(new Date())).find((d) =>
      d.productId.equals(a.productId),
    )!;
    expect(deal).toMatchObject({ stock: 6, soldPct: 40 });
    await closeUnpaidOrder(id, "cancelled");
    expect(await sold()).toBe(0);
  });

  it("takes nothing off a sale that started since", async () => {
    await sale(new Date(Date.now() - 60_000));
    const { id } = orderIn(await pay(me, await add(me.jar, a, 4)).expect(201));
    await sale(new Date(Date.now() - 1000));
    await Offer.updateOne({ _id: a._id }, { saleSold: 3 });
    await closeUnpaidOrder(id, "expired");
    expect(await sold()).toBe(3);
    expect(await held(a)).toBe(0);
  });

  it("doesn't count without a sale", async () => {
    await pay(me, await add(me.jar, a)).expect(201);
    expect((await Offer.findById(a._id).lean())!.saleSold ?? 0).toBe(0);
  });
});
