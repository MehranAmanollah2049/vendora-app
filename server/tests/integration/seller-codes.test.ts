import mongoose from "mongoose";
import { beforeEach, describe, expect, it } from "vitest";

import { insertDemoData } from "../../seed/demo.js";
import { inTransaction } from "../../src/lib/after-commit.js";
import { settleAfterResponse } from "../../src/lib/after-response.js";
import { DiscountCode } from "../../src/modules/discounts/discount-code.model.js";
import { Notification } from "../../src/modules/notifications/notification.model.js";
import { Shipment } from "../../src/modules/orders/shipment.model.js";
import { sendAnnouncement } from "../../src/modules/seller/codes.service.js";
import type {
  CodeScopeOption,
  SellerCode,
} from "../../src/modules/seller/seller.types.js";
import { Store } from "../../src/modules/stores/store.model.js";
import { User } from "../../src/modules/users/user.model.js";
import { postToWallet } from "../../src/modules/wallet/ledger.service.js";
import { createUser, signIn, type Jar } from "../helpers/auth.js";
import {
  add,
  app,
  b,
  buyer,
  data,
  pay,
  send,
  type Buyer,
} from "../helpers/checkout.js";
import { useTestDb } from "../helpers/db.js";

useTestDb();
let seller: Jar;
const SELLER = "seller@example.com";
const DAY = 86_400_000;
const inDays = (days: number) => new Date(Date.now() + days * DAY);

beforeEach(async () => {
  await insertDemoData(mongoose.connection.db!, data, { priceHistory: false });
  const owner = await createUser({ email: SELLER });
  await User.updateOne({ _id: owner._id }, { storeId: b.storeId });
  await Store.updateOne({ _id: b.storeId }, { ownerId: owner._id });
  seller = await signIn(app, SELLER);
  // Only the buyers a test makes have bought from the store.
  await Shipment.deleteMany({ storeId: b.storeId });
  await DiscountCode.deleteMany({ storeId: b.storeId });
});

const body = (more: object = {}) => ({
  code: "shop-15",
  type: "percent",
  value: 15,
  startsAt: inDays(-1).toISOString(),
  endsAt: inDays(30).toISOString(),
  ...more,
});

const create = (more?: object) =>
  send(seller, "post", "/seller/discount-codes", body(more));
const made = (res: { body: unknown }) =>
  (res.body as { data: SellerCode }).data;
const errorCode = (res: { body: unknown }) =>
  (res.body as { error: { code: string } }).error.code;

/** A buyer with a paid order from the store. */
async function pastBuyer(email: string): Promise<Buyer> {
  const me = await buyer(email);
  await inTransaction((session) =>
    postToWallet(session, me.user._id, {
      amount: 10_000_000,
      kind: "deposit",
      ref: {},
    }),
  );
  const cart = await add(me.jar, b);
  await pay(me, cart, { paymentMethod: "wallet" }).expect(201);
  await settleAfterResponse();
  return me;
}

describe("seller discount codes", () => {
  it("creates, lists, pauses and deletes a code of the store", async () => {
    const code = made(await create().expect(201));
    expect(code).toMatchObject({
      code: "SHOP-15",
      maxDiscount: null,
      minSubtotal: 0,
      totalLimit: null,
      perUserLimit: 1,
      status: "active",
      scope: { categories: [], brands: [] },
      announcement: null,
    });
    const list = await send(seller, "get", "/seller/discount-codes", {});
    expect(list.body).toMatchObject({
      data: [{ id: code.id }],
      meta: { page: 1, total: 1, totalPages: 1 },
    });
    const paused = await send(
      seller,
      "patch",
      `/seller/discount-codes/${code.id}`,
      { isActive: false, totalLimit: 5 },
    ).expect(200);
    expect(made(paused)).toMatchObject({ status: "paused", totalLimit: 5 });
    const fixed = await send(
      seller,
      "patch",
      `/seller/discount-codes/${code.id}`,
      { type: "fixed", value: 2500, totalLimit: null },
    ).expect(200);
    expect(made(fixed)).toMatchObject({ type: "fixed", totalLimit: null });
    await send(
      seller,
      "delete",
      `/seller/discount-codes/${code.id}`,
      {},
    ).expect(204);
    expect(await DiscountCode.exists({ _id: code.id })).toBeNull();
  });

  it("works at checkout on the store's items", async () => {
    await create({ code: "SHOP15" }).expect(201);
    const me = await buyer();
    await add(me.jar, b);
    const res = await send(me.jar, "post", "/cart/discount", {
      code: "shop15",
    }).expect(200);
    expect((res.body as { data: { amount: number } }).data.amount).toBe(
      Math.round(b.price * 0.15),
    );
  });

  it("may never end", async () => {
    const forever = made(
      await create({ code: "FOREVER", endsAt: null }).expect(201),
    );
    expect(forever).toMatchObject({ endsAt: null, status: "active" });
    expect((await DiscountCode.findById(forever.id).lean())!.endsAt).toBe(
      undefined,
    );
    const me = await buyer();
    await add(me.jar, b);
    await send(me.jar, "post", "/cart/discount", { code: "forever" }).expect(
      200,
    );
    // An end, then none again.
    const path = `/seller/discount-codes/${forever.id}`;
    const ends = inDays(5).toISOString();
    await send(seller, "patch", path, { endsAt: ends }).expect(200);
    const back = await send(seller, "patch", path, { endsAt: null }).expect(
      200,
    );
    expect(made(back).endsAt).toBeNull();
  });

  it("checks the code", async () => {
    await create({ value: 91 }).expect(422);
    await create({ endsAt: inDays(-2).toISOString() }).expect(422);
    await create({ code: "AB" }).expect(422);
    await create({ extra: 1 }).expect(422);
    await create().expect(201);
    const twice = await create().expect(422);
    expect(twice.body).toMatchObject({
      error: { details: { fields: { code: "This code is taken" } } },
    });
  });

  it("keeps other stores' codes out of reach", async () => {
    // The platform's own.
    const theirs = (await DiscountCode.findOne({ code: "WINTER10" }).lean())!;
    const path = `/seller/discount-codes/${String(theirs._id)}`;
    await send(seller, "patch", path, { isActive: false }).expect(404);
    await send(seller, "delete", path, {}).expect(404);
    await send(seller, "post", `${path}/announce`, {}).expect(404);
    const me = await buyer();
    await send(me.jar, "get", "/seller/discount-codes", {}).expect(403);
  });

  it("announces once, to past buyers with promotions on", async () => {
    const one = await pastBuyer("one@example.com");
    const off = await pastBuyer("off@example.com");
    await User.updateOne(
      { _id: off.user._id },
      { "notificationPrefs.promotions": false },
    );
    await buyer("never@example.com");
    const audience = await send(
      seller,
      "get",
      "/seller/discount-codes/audience",
      {},
    ).expect(200);
    expect(audience.body).toEqual({ data: { count: 1 } });

    const code = made(await create().expect(201));
    const path = `/seller/discount-codes/${code.id}/announce`;
    const [first, second] = await Promise.all([
      send(seller, "post", path, {}),
      send(seller, "post", path, {}),
    ]);
    expect([first.status, second.status].sort()).toEqual([200, 409]);
    expect(errorCode(first.status === 409 ? first : second)).toBe(
      "ALREADY_ANNOUNCED",
    );
    // The answer already counts who it reached.
    expect(
      made(first.status === 200 ? first : second).announcement,
    ).toMatchObject({ count: 1 });
    await settleAfterResponse();
    await sendAnnouncement(code.id);

    const sent = await Notification.find({ type: "code.announced" }).lean();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      userId: one.user._id,
      category: "promotions",
      params: { code: "SHOP-15", type: "percent", value: 15, min: 0 },
    });
    expect(sent[0]!.link).toMatch(/^\/store\//);
    const list = await send(seller, "get", "/seller/discount-codes", {});
    expect(
      (list.body as { data: SellerCode[] }).data[0]!.announcement,
    ).toMatchObject({ count: 1 });
  });

  it("announces a later code at its start, and never a paused one", async () => {
    await pastBuyer("one@example.com");
    const later = made(
      await create({
        code: "LATER-1",
        startsAt: inDays(3).toISOString(),
        announce: true,
      }).expect(201),
    );
    expect(later.status).toBe("scheduled");
    expect(later.announcement).toMatchObject({ count: null });
    await sendAnnouncement(later.id);
    expect(await Notification.countDocuments({ type: "code.announced" })).toBe(
      0,
    );

    const paused = made(await create({ isActive: false }).expect(201));
    const res = await send(
      seller,
      "post",
      `/seller/discount-codes/${paused.id}/announce`,
      {},
    ).expect(409);
    expect(errorCode(res)).toBe("CONFLICT");
  });

  it("offers the store's own categories and brands as scope", async () => {
    const res = await send(
      seller,
      "get",
      "/seller/discount-codes/scope?kind=category",
      {},
    ).expect(200);
    const options = (res.body as { data: CodeScopeOption[] }).data;
    expect(options.length).toBeGreaterThan(0);
    const product = data.products.find((p) => p._id.equals(b.productId))!;
    expect(options.map((o) => o.id)).toContain(String(product.categoryId));
    const none = await send(
      seller,
      "get",
      "/seller/discount-codes/scope?kind=brand&q=zzzzzz",
      {},
    ).expect(200);
    expect(none.body).toEqual({ data: [] });

    const scoped = made(
      await create({
        scope: { categoryIds: [options[0]!.id], brandIds: [] },
      }).expect(201),
    );
    expect(scoped.scope.categories).toEqual([
      { id: options[0]!.id, name: options[0]!.name },
    ]);
  });
});
