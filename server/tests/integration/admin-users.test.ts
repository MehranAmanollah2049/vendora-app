import mongoose, { trusted } from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { insertDemoData } from "../../seed/demo.js";
import { settleAfterResponse } from "../../src/lib/after-response.js";
import type {
  AdminOrderRow,
  AdminUser,
  AdminUserRow,
} from "../../src/modules/admin/admin.types.js";
import { Notification } from "../../src/modules/notifications/notification.model.js";
import { User } from "../../src/modules/users/user.model.js";
import { createUser, PASSWORD, signIn, type Jar } from "../helpers/auth.js";
import { add, app, b, buyer, data, pay, send } from "../helpers/checkout.js";
import { useTestDb } from "../helpers/db.js";
import { APP_ORIGIN } from "../setup.js";

useTestDb();
let admin: Jar;
let adminId: string;

beforeEach(async () => {
  await insertDemoData(mongoose.connection.db!, data, { priceHistory: false });
  adminId = (await createUser({ email: "boss@example.com", role: "admin" })).id;
  admin = await signIn(app, "boss@example.com");
});

const rows = (res: { body: unknown }) =>
  (res.body as { data: AdminUserRow[] }).data;
const errorCode = (res: { body: unknown }) =>
  (res.body as { error: { code: string } }).error.code;
const patch = (jar: Jar, id: string, body: object) =>
  send(jar, "patch", `/admin/users/${id}`, body);

describe("admin users", () => {
  it("is for admins only", async () => {
    const someone = await buyer();
    await send(someone.jar, "get", "/admin/users", {}).expect(403);
    await patch(someone.jar, adminId, { status: "deactivated" }).expect(403);
  });

  it("lists users with search, role and their orders and wallet", async () => {
    const me = await buyer("zelda.q@example.com");
    await User.updateOne({ _id: me.user._id }, { name: "Zelda Quill" });
    const cart = await add(me.jar, b);
    await pay(me, cart, { paymentMethod: "gateway" }).expect(201);

    const found = rows(
      await send(admin, "get", "/admin/users?q=zelda.q", {}).expect(200),
    );
    expect(found).toEqual([
      expect.objectContaining({
        id: me.user.id,
        name: "Zelda Quill",
        role: "user",
        status: "active",
        // Not paid yet.
        orders: 0,
        wallet: 0,
        me: false,
      }),
    ]);
    const admins = rows(
      await send(admin, "get", "/admin/users?role=admin", {}).expect(200),
    );
    expect(admins.every((u) => u.role === "admin")).toBe(true);
    expect(admins.find((u) => u.id === adminId)?.me).toBe(true);
    const sellers = rows(
      await send(admin, "get", "/admin/users?role=seller", {}).expect(200),
    );
    expect(sellers.every((u) => u.store !== null)).toBe(true);

    const one = await send(admin, "get", `/admin/users/${me.user.id}`, {});
    expect((one.body as { data: AdminUser }).data).toMatchObject({
      name: "Zelda Quill",
      store: null,
    });
    const orders = await send(
      admin,
      "get",
      `/admin/orders?buyer=${me.user.id}`,
      {},
    ).expect(200);
    expect((orders.body as { data: AdminOrderRow[] }).data).toHaveLength(1);
  });

  it("makes an admin who can use the panel at once, and tells them", async () => {
    const person = await buyer();
    await send(person.jar, "get", "/admin/summary", {}).expect(403);
    await patch(admin, person.user.id, { role: "admin" }).expect(204);
    await settleAfterResponse();
    await send(person.jar, "get", "/admin/summary", {}).expect(200);
    expect(
      await Notification.findOne({ userId: person.user._id }).lean(),
    ).toMatchObject({
      category: "security",
      type: "role.changed",
      params: { role: "admin" },
    });
    await patch(admin, person.user.id, { role: "user" }).expect(204);
    await send(person.jar, "get", "/admin/summary", {}).expect(403);
  });

  it("deactivates: signed out everywhere and can't sign in", async () => {
    const person = await buyer();
    await patch(admin, person.user.id, { status: "deactivated" }).expect(204);
    const res = await send(person.jar, "get", "/me", {}).expect(401);
    expect(errorCode(res)).toBe("SESSION_REVOKED");
    const login = await request(app)
      .post("/api/v1/auth/login")
      .set("Origin", APP_ORIGIN)
      .send({ email: "person@example.com", password: PASSWORD })
      .expect(401);
    expect(errorCode(login)).toBe("INVALID_CREDENTIALS");
    await patch(admin, person.user.id, { status: "active" }).expect(204);
    await signIn(app, "person@example.com");
  });

  it("never changes your own account", async () => {
    for (const body of [{ role: "user" }, { status: "deactivated" }]) {
      const res = await patch(admin, adminId, body).expect(409);
      expect(errorCode(res)).toBe("OWN_ACCOUNT");
    }
    await patch(admin, adminId, {}).expect(422);
  });

  it("keeps one active admin when two demote each other at once", async () => {
    await User.deleteMany({ role: "admin", _id: trusted({ $ne: adminId }) });
    const other = await createUser({
      email: "omar@example.com",
      role: "admin",
    });
    const omar = await signIn(app, "omar@example.com");
    const [a, b2] = await Promise.all([
      patch(admin, other.id, { role: "user" }),
      patch(omar, adminId, { role: "user" }),
    ]);
    const statuses = [a.status, b2.status].sort();
    // The loser either lost its own admin role first (403) or found it
    // was the last admin (409).
    expect(statuses[0]).toBe(204);
    expect([403, 409]).toContain(statuses[1]);
    expect(await User.countDocuments({ role: "admin" })).toBe(1);
  });
});
