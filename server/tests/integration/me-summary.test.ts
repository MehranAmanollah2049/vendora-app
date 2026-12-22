import { Types } from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import { Order } from "../../src/modules/orders/order.model.js";
import { Account } from "../../src/modules/wallet/account.model.js";
import { cookieHeader, createUser, signIn, type Jar } from "../helpers/auth.js";
import { useTestDb } from "../helpers/db.js";
import { APP_ORIGIN } from "../setup.js";

useTestDb();
const app = createApp();

const getSummary = (jar: Partial<Jar>) =>
  request(app)
    .get("/api/v1/me/summary")
    .set("Origin", APP_ORIGIN)
    .set("Cookie", cookieHeader(jar));

let jar: Jar;
let userId: Types.ObjectId;
beforeEach(async () => {
  userId = (await createUser())._id;
  jar = await signIn(app);
});

describe("GET /api/v1/me/summary", () => {
  it("is zero for a new buyer", async () => {
    const res = await getSummary(jar).expect(200);
    expect(res.body).toEqual({
      data: {
        balance: 0,
        orders: { inProgress: 0, unpaid: 0, delivered: 0, cancelled: 0 },
      },
    });
  });

  it("counts only the caller's orders, by tile, and the wallet", async () => {
    const mine = [
      "paid",
      "paid",
      "pending_payment",
      "completed",
      "cancelled",
      "expired",
    ];
    // Shape-only rows: the counts read nothing but owner and status (number is unique).
    await Order.collection.insertMany([
      ...mine.map((status, i) => ({ userId, status, number: `VD-${i}` })),
      { userId: new Types.ObjectId(), status: "paid", number: "VD-x" },
    ]);
    await Account.collection.insertMany([
      { owner: `user:${userId.toHexString()}`, available: 12_345, pending: 0 },
      {
        owner: `user:${new Types.ObjectId().toHexString()}`,
        available: 9,
        pending: 0,
      },
    ]);
    const res = await getSummary(jar).expect(200);
    expect(res.body).toEqual({
      data: {
        balance: 12_345,
        orders: { inProgress: 2, unpaid: 1, delivered: 1, cancelled: 2 },
      },
    });
  });

  it("needs a session", async () => {
    await getSummary({}).expect(401);
  });
});
