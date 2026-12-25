import mongoose, { Types } from "mongoose";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { buildDemoData } from "../../seed/demo.js";
import { createApp } from "../../src/app.js";
import { settleAfterResponse } from "../../src/lib/after-response.js";
import { realtime } from "../../src/lib/drivers/realtime.js";
import { Notification } from "../../src/modules/notifications/notification.model.js";
import { notify } from "../../src/modules/notifications/notification.service.js";
import { User } from "../../src/modules/users/user.model.js";
import { issueOneTimeToken } from "../../src/modules/auth/one-time-token.service.js";
import {
  cookieHeader,
  createUser,
  PASSWORD,
  setCookies,
  signIn,
  verifyCode,
  type Jar,
} from "../helpers/auth.js";
import { codeIn, lastMailTo } from "../helpers/mail.js";
import { useTestDb } from "../helpers/db.js";
import { APP_ORIGIN } from "../setup.js";

useTestDb();
const app = createApp();
const publish = vi.spyOn(realtime(), "publish");

let jar: Jar;
let userId: Types.ObjectId;
beforeEach(async () => {
  userId = (await createUser())._id;
  jar = await signIn(app);
  // Signing in is a notification itself; each test starts without it.
  await settleAfterResponse();
  await Notification.deleteMany();
  publish.mockClear();
});
afterEach(settleAfterResponse);

const get = (path: string) =>
  request(app).get(`/api/v1${path}`).set("Cookie", cookieHeader(jar));
const post = (path: string, body?: object) =>
  request(app)
    .post(`/api/v1${path}`)
    .set("Origin", APP_ORIGIN)
    .set("Cookie", cookieHeader(jar))
    .set("X-CSRF-Token", jar.csrf_token)
    .send(body);

const review = (product = "Mug") =>
  ({
    category: "reviews",
    type: "review.approved",
    params: { product },
    link: "/products/mug",
  }) as const;
type Listed = { id: string; params: { product: string } };
const products = (body: unknown) =>
  (body as { data: Listed[] }).data.map((n) => n.params.product);

describe("notify", () => {
  it("saves it and tells the person's own channel only its id", async () => {
    await notify(userId, review());
    const res = await get("/notifications").expect(200);
    expect(res.body).toEqual({
      data: [
        {
          id: expect.any(String) as string,
          ...review(),
          readAt: null,
          createdAt: expect.any(String) as string,
        },
      ],
      meta: { nextCursor: null, page: 1, limit: 20, total: 1, totalPages: 1 },
    });
    const { data } = res.body as { data: Listed[] };
    expect(publish.mock.calls).toEqual([
      [
        `private-user-${userId.toHexString()}`,
        "notification.created",
        { id: data[0]!.id },
      ],
    ]);
  });

  it("does nothing when the category is off or the person is gone", async () => {
    await User.updateOne(
      { _id: userId },
      { "notificationPrefs.reviews": false },
    );
    await notify(userId, review());
    await notify(new Types.ObjectId(), review());
    expect(await Notification.countDocuments()).toBe(0);
    expect(publish).not.toHaveBeenCalled();
  });
});

describe("security notifications", () => {
  const saved = async () => {
    await settleAfterResponse();
    return (await Notification.find().sort({ _id: 1 })).map(
      ({ category, type }) => `${category}:${type}`,
    );
  };

  it("tells about a sign-in, also for accounts older than the category", async () => {
    await User.collection.updateOne(
      { _id: userId },
      { $unset: { "notificationPrefs.security": "" } },
    );
    await signIn(app);
    expect(await saved()).toEqual(["security:session.created"]);
    expect((await Notification.findOne())!.params).toEqual({
      method: "password",
      device: "Unknown device",
    });
  });

  it("stays quiet when the category is off", async () => {
    await User.updateOne(
      { _id: userId },
      { "notificationPrefs.security": false },
    );
    await signIn(app);
    expect(await saved()).toEqual([]);
  });

  it("says nothing about the sign-in that ends a sign-up", async () => {
    const email = "new@example.com";
    const res = await request(app)
      .post("/api/v1/auth/signup")
      .set("Origin", APP_ORIGIN)
      .send({ name: "New Person", email, password: PASSWORD })
      .expect(202);
    await verifyCode(
      app,
      setCookies(res).code_challenge!.value,
      codeIn(lastMailTo(email)),
    ).expect(200);
    expect(await saved()).toEqual([]);
  });

  it("tells about a password reset", async () => {
    const token = await issueOneTimeToken("password_reset", userId);
    await request(app)
      .post("/api/v1/auth/reset-password")
      .set("Origin", APP_ORIGIN)
      .send({ token, password: "Another-horse-10" })
      .expect(204);
    expect(await saved()).toEqual(["security:password.reset"]);
  });
});

describe("GET /api/v1/notifications", () => {
  it("pages newest first, and filters unread", async () => {
    for (const name of ["a", "b", "c"]) await notify(userId, review(name));
    const first = await get("/notifications?limit=2").expect(200);
    expect(products(first.body)).toEqual(["c", "b"]);
    const { data, meta } = first.body as {
      data: Listed[];
      meta: { nextCursor: string };
    };
    const second = await get(
      `/notifications?limit=2&cursor=${meta.nextCursor}`,
    ).expect(200);
    expect(products(second.body)).toEqual(["a"]);
    expect(second.body).toMatchObject({ meta: { nextCursor: null } });

    await post(`/notifications/${data[0]!.id}/read`).expect(204);
    const unread = await get("/notifications?unread=1").expect(200);
    expect(products(unread.body)).toEqual(["b", "a"]);
  });

  it("pages by number with the totals", async () => {
    for (const name of ["a", "b", "c"]) await notify(userId, review(name));
    const res = await get("/notifications?limit=2&page=2").expect(200);
    expect(products(res.body)).toEqual(["a"]);
    expect(res.body).toMatchObject({
      meta: { page: 2, limit: 2, total: 3, totalPages: 2, nextCursor: null },
    });
  });

  it("filters by category", async () => {
    await notify(userId, review("a"));
    await notify(userId, {
      category: "orders",
      type: "order.paid",
      params: { number: "V-1" },
      link: "/account/orders",
    });
    expect(
      products((await get("/notifications?category=reviews")).body),
    ).toEqual(["a"]);
    const orders = (await get("/notifications?category=orders&unread=1"))
      .body as { data: { type: string }[] };
    expect(orders.data.map((n) => n.type)).toEqual(["order.paid"]);
  });

  it("refuses bad queries", async () => {
    for (const query of [
      "cursor=x",
      "limit=101",
      "unread=yes",
      "foo=1",
      "category=nope",
      "page=0",
    ]) {
      await get(`/notifications?${query}`).expect(422);
    }
  });
});

describe("reading", () => {
  const count = async () =>
    (
      (await get("/notifications/unread-count").expect(200))
        .body as unknown as {
        data: { count: number };
      }
    ).data.count;

  it("marks one read (twice is fine), then all", async () => {
    for (const name of ["a", "b", "c"]) await notify(userId, review(name));
    expect(await count()).toBe(3);
    const one = await Notification.findOne();
    await post(`/notifications/${one!.id}/read`).expect(204);
    const readAt = (await Notification.findById(one!._id))!.readAt;
    await post(`/notifications/${one!.id}/read`).expect(204);
    expect((await Notification.findById(one!._id))!.readAt).toEqual(readAt);
    expect(await count()).toBe(2);
    await post("/notifications/read-all").expect(204);
    expect(await count()).toBe(0);
  });

  it("never shows or touches someone else's", async () => {
    const other = await createUser({ email: "other@example.com" });
    await notify(other._id, review());
    const theirs = await Notification.findOne();
    expect(products((await get("/notifications")).body)).toEqual([]);
    expect(await count()).toBe(0);
    await post(`/notifications/${theirs!.id}/read`).expect(404);
    await post("/notifications/read-all").expect(204);
    expect((await Notification.findOne())!.readAt).toBeNull();
  });

  it("needs a session and the CSRF token", async () => {
    await request(app).get("/api/v1/notifications").expect(401);
    await request(app).get("/api/v1/notifications/unread-count").expect(401);
    await request(app)
      .post("/api/v1/notifications/read-all")
      .set("Origin", APP_ORIGIN)
      .set("Cookie", cookieHeader({ access_token: jar.access_token }))
      .expect(403);
  });
});

describe("/api/v1/notifications/settings", () => {
  const put = (body: object) =>
    request(app)
      .put("/api/v1/notifications/settings")
      .set("Origin", APP_ORIGIN)
      .set("Cookie", cookieHeader(jar))
      .set("X-CSRF-Token", jar.csrf_token)
      .send(body);
  const allOn = {
    orders: true,
    payments: true,
    requests: true,
    qa: true,
    reviews: true,
    seller: true,
    admin: true,
    promotions: true,
    security: true,
  };

  it("lists every category, on by default, also for older accounts", async () => {
    await User.collection.updateOne(
      { _id: userId },
      { $unset: { "notificationPrefs.security": "" } },
    );
    expect((await get("/notifications/settings").expect(200)).body).toEqual({
      data: allOn,
    });
  });

  it("turns one off, keeps the rest, and stops new ones of that kind", async () => {
    expect((await put({ reviews: false }).expect(200)).body).toEqual({
      data: { ...allOn, reviews: false },
    });
    expect((await get("/notifications/settings")).body).toEqual({
      data: { ...allOn, reviews: false },
    });
    await notify(userId, review());
    expect(await Notification.countDocuments()).toBe(0);
    await put({ reviews: true }).expect(200);
    await notify(userId, review());
    expect(await Notification.countDocuments()).toBe(1);
  });

  it("refuses bad bodies, guests and a missing CSRF token", async () => {
    for (const body of [{}, { reviews: "no" }, { nope: true }])
      await put(body).expect(422);
    await request(app).get("/api/v1/notifications/settings").expect(401);
    await request(app)
      .put("/api/v1/notifications/settings")
      .set("Origin", APP_ORIGIN)
      .set("Cookie", cookieHeader({ access_token: jar.access_token }))
      .send({ reviews: false })
      .expect(403);
  });
});

describe("POST /api/v1/realtime/auth", () => {
  const auth = (channel: string, socketId = "12.34") =>
    post("/realtime/auth", { socketId, channel });

  it("signs only the channels a person may hear", async () => {
    const own = `private-user-${userId.toHexString()}`;
    const storeId = new Types.ObjectId();
    const store = `private-store-${storeId.toHexString()}`;
    expect((await auth(own).expect(200)).body).toEqual({
      data: { auth: "noop" },
    });
    // Presence (live sessions in Profile): one's own devices only.
    await auth(`presence-user-${userId.toHexString()}`).expect(200);
    for (const channel of [
      `presence-user-${new Types.ObjectId().toHexString()}`,
      `private-user-${new Types.ObjectId().toHexString()}`,
      store,
      "private-store-null",
      "private-admins",
    ]) {
      await auth(channel).expect(403);
    }
    await User.updateOne({ _id: userId }, { storeId, role: "admin" });
    await auth(store).expect(200);
    await auth("private-admins").expect(200);
  });

  it("refuses a malformed socket id and guests", async () => {
    const own = `private-user-${userId.toHexString()}`;
    await auth(own, "12.34:private-admins").expect(422);
    await request(app)
      .post("/api/v1/realtime/auth")
      .set("Origin", APP_ORIGIN)
      .send({ socketId: "12.34", channel: own })
      .expect(401);
  });
});

it("seeded notifications validate and list newest first", async () => {
  const { notifications, users } = buildDemoData({
    now: new Date(),
    adminEmail: "admin@admin.com",
    adminPasswordHash: "unused",
    demoPasswordHash: "unused",
  });
  await mongoose.connection
    .db!.collection("notifications")
    .insertMany(notifications);
  for (const n of await Notification.find()) await n.validate();
  const buyer = users.find((u) => u.email === "user@example.com")!;
  const own = await Notification.find({ userId: buyer._id }).sort({ _id: -1 });
  expect(own.length).toBeGreaterThan(2);
  expect(own.filter((n) => !n.readAt)).toHaveLength(2);
  const times = own.map((n) => n.createdAt.getTime());
  expect(times).toEqual([...times].sort((a, b) => b - a));
});
