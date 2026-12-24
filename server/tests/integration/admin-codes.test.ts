import mongoose, { trusted } from "mongoose";
import { beforeEach, describe, expect, it } from "vitest";

import { insertDemoData } from "../../seed/demo.js";
import { inTransaction } from "../../src/lib/after-commit.js";
import { settleAfterResponse } from "../../src/lib/after-response.js";
import { DiscountCode } from "../../src/modules/discounts/discount-code.model.js";
import { Notification } from "../../src/modules/notifications/notification.model.js";
import type {
  CodeScopeOption,
  CodeStats,
  SellerCode,
} from "../../src/modules/seller/seller.types.js";
import { User } from "../../src/modules/users/user.model.js";
import { postToWallet } from "../../src/modules/wallet/ledger.service.js";
import { createUser, signIn, type Jar } from "../helpers/auth.js";
import { a, add, app, b, buyer, data, pay, send } from "../helpers/checkout.js";
import { useTestDb } from "../helpers/db.js";

useTestDb();
let admin: Jar;
const DAY = 86_400_000;

beforeEach(async () => {
  await insertDemoData(mongoose.connection.db!, data, { priceHistory: false });
  await createUser({ email: "boss@example.com", role: "admin" });
  admin = await signIn(app, "boss@example.com");
  await DiscountCode.deleteMany({ storeId: null });
});

const create = (more: object = {}) =>
  send(admin, "post", "/admin/discount-codes", {
    code: "VENDORA10",
    type: "percent",
    value: 10,
    startsAt: new Date(Date.now() - DAY).toISOString(),
    endsAt: new Date(Date.now() + 30 * DAY).toISOString(),
    ...more,
  });
const made = (res: { body: unknown }) =>
  (res.body as { data: SellerCode }).data;

describe("admin platform codes", () => {
  it("is for admins only", async () => {
    const someone = await buyer();
    await send(someone.jar, "get", "/admin/discount-codes", {}).expect(403);
  });

  it("works on every store at checkout, and counts its usage", async () => {
    const code = made(await create().expect(201));
    expect(await DiscountCode.findById(code.id).lean()).toMatchObject({
      storeId: null,
    });
    const me = await buyer();
    await inTransaction((session) =>
      postToWallet(session, me.user._id, {
        amount: 10_000_000,
        kind: "deposit",
        ref: {},
      }),
    );
    await add(me.jar, a);
    const cart = await add(me.jar, b);
    const quote = await send(me.jar, "post", "/cart/discount", {
      code: "vendora10",
    }).expect(200);
    const amount = (quote.body as { data: { amount: number } }).data.amount;
    expect(amount).toBe(Math.round((a.price + b.price) / 10));
    await pay(me, cart, {
      paymentMethod: "wallet",
      discountCode: "VENDORA10",
      total: cart.totals.total - amount,
    }).expect(201);
    await settleAfterResponse();

    const list = await send(admin, "get", "/admin/discount-codes", {});
    const body = list.body as {
      data: SellerCode[];
      meta: { stats: CodeStats };
    };
    expect(body.data).toEqual([
      expect.objectContaining({ id: code.id, usedCount: 1, given: amount }),
    ]);
    expect(body.meta.stats).toEqual({
      redemptions: 1,
      given: amount,
      active: 1,
    });
  });

  it("announces to every buyer with promotions on, linking home", async () => {
    const on = await createUser({ email: "on@example.com" });
    const off = await createUser({ email: "off@example.com" });
    await User.updateOne(
      { _id: off._id },
      { "notificationPrefs.promotions": false },
    );
    const code = made(await create().expect(201));
    const res = await send(
      admin,
      "post",
      `/admin/discount-codes/${code.id}/announce`,
      {},
    ).expect(200);
    const everyone = await User.countDocuments({
      status: "active",
      "notificationPrefs.promotions": trusted({ $ne: false }),
    });
    expect(made(res).announcement?.count).toBe(everyone);
    await settleAfterResponse();
    expect(await Notification.findOne({ userId: on._id }).lean()).toMatchObject(
      {
        type: "code.announced",
        link: "/",
        params: { store: "Vendora", code: "VENDORA10" },
      },
    );
    expect(await Notification.exists({ userId: off._id })).toBeNull();
  });

  it("scopes from the whole catalog, and keeps sellers' codes apart", async () => {
    const res = await send(
      admin,
      "get",
      "/admin/discount-codes/scope?kind=brand",
      {},
    ).expect(200);
    expect(
      (res.body as { data: CodeScopeOption[] }).data.length,
    ).toBeGreaterThan(0);
    await create().expect(201);
    const sellerCode = await DiscountCode.create({
      code: "SHOP-ONLY",
      storeId: b.storeId,
      type: "fixed",
      value: 500,
      startsAt: new Date(),
    });
    const list = await send(admin, "get", "/admin/discount-codes", {});
    const ids = (list.body as { data: SellerCode[] }).data.map((c) => c.id);
    expect(ids).not.toContain(sellerCode.id);
    await send(admin, "patch", `/admin/discount-codes/${sellerCode.id}`, {
      isActive: false,
    }).expect(404);
  });
});
