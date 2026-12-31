import mongoose from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { insertDemoData } from "../../seed/demo.js";
import { settleAfterResponse } from "../../src/lib/after-response.js";
import { actionOf } from "../../src/modules/admin/audit.middleware.js";
import type {
  AdminAuditEntry,
  AdminBanner,
} from "../../src/modules/admin/admin.types.js";
import { Banner } from "../../src/modules/home/banner.model.js";
import type { PublicHome } from "../../src/modules/home/home.types.js";
import { createUser, signIn, type Jar } from "../helpers/auth.js";
import { app, buyer, data, send } from "../helpers/checkout.js";
import { useTestDb } from "../helpers/db.js";

useTestDb();
let admin: Jar;

beforeEach(async () => {
  await insertDemoData(mongoose.connection.db!, data, { priceHistory: false });
  await createUser({ email: "boss@example.com", role: "admin" });
  admin = await signIn(app, "boss@example.com");
});

const image = data.banners[0]!.image.en;
const home = async () =>
  (
    (await request(app).get("/api/v1/home").expect(200)).body as {
      data: PublicHome;
    }
  ).data;
const banners = async () =>
  (
    (await send(admin, "get", "/admin/banners", {}).expect(200)).body as {
      data: AdminBanner[];
    }
  ).data;
const audit = async (query = "") => {
  await settleAfterResponse();
  return (await send(admin, "get", `/admin/audit-log${query}`, {}).expect(200))
    .body as { data: AdminAuditEntry[]; meta: { total: number } };
};

describe("admin banners", () => {
  it("loads the seeded banners through the model", async () => {
    expect(await Banner.countDocuments()).toBe(data.banners.length);
  });

  it("adds, hides, reorders and deletes; the home page follows", async () => {
    const someone = await buyer();
    await send(someone.jar, "get", "/admin/banners", {}).expect(403);

    const created = await send(admin, "post", "/admin/banners", {
      placement: "home",
      image: { en: image },
      link: "/deals",
      title: { en: "Winter sound sale" },
    }).expect(201);
    const id = (created.body as { data: AdminBanner }).data.id;
    expect((await home()).banners.at(-1)).toMatchObject({
      id,
      title: "Winter sound sale",
      link: "/deals",
    });

    const order = (await banners())
      .filter((x) => x.placement === "home")
      .map((x) => x.id);
    await send(admin, "post", "/admin/banners/reorder", {
      ids: [id, ...order.filter((x) => x !== id)],
    }).expect(204);
    expect((await home()).banners[0]!.id).toBe(id);

    await send(admin, "patch", `/admin/banners/${id}`, {
      isActive: false,
    }).expect(204);
    expect((await home()).banners.some((x) => x.id === id)).toBe(false);

    await send(admin, "delete", `/admin/banners/${id}`, {}).expect(204);
    await send(admin, "delete", `/admin/banners/${id}`, {}).expect(404);
  });

  it("takes stored images and paths on Vendora only", async () => {
    for (const body of [
      {
        placement: "home",
        image: { en: "https://evil.example/a.webp" },
        link: "/deals",
      },
      { placement: "home", image: { en: image }, link: "https://evil.example" },
      { placement: "home", image: { en: image }, link: "//evil.example" },
      { placement: "side", image: { en: image }, link: "/deals" },
    ]) {
      await send(admin, "post", "/admin/banners", body).expect(422);
    }
  });
});

describe("admin settings", () => {
  it("saves only what changed, and the shop uses it", async () => {
    const before = await send(admin, "get", "/admin/settings", {}).expect(200);
    expect(before.body).toEqual({
      data: {
        autoProcess: { enabled: true, intervalSec: 10 },
        commissionRate: 0.05,
        shippingFee: 500,
        freeShippingOver: 100_000,
        paymentTimeoutMin: 15,
        storyEveryHours: 36,
      },
    });
    const res = await send(admin, "patch", "/admin/settings", {
      autoProcess: { intervalSec: 30 },
      freeShippingOver: null,
    }).expect(200);
    expect(res.body).toMatchObject({
      data: {
        autoProcess: { enabled: true, intervalSec: 30 },
        freeShippingOver: null,
        shippingFee: 500,
      },
    });
    expect((await home()).freeShippingOver).toBeNull();

    for (const body of [
      {},
      { commissionRate: 0.6 },
      { autoProcess: { intervalSec: 2 } },
      { paymentTimeoutMin: 200 },
      { shippingFee: 4.5 },
      { other: 1 },
    ]) {
      await send(admin, "patch", "/admin/settings", body).expect(422);
    }
    const someone = await buyer();
    await send(someone.jar, "patch", "/admin/settings", {
      shippingFee: 0,
    }).expect(403);
  });

  it("sets Vendora's own returns", async () => {
    await send(admin, "patch", "/admin/vendora/store", {
      returnDays: 30,
    }).expect(200);
    const res = await send(admin, "get", "/admin/vendora/store", {});
    expect((res.body as { data: { returnDays: number } }).data.returnDays).toBe(
      30,
    );
  });

  it("tells anyone when the demo was last reset", async () => {
    const res = await request(app).get("/api/v1/demo").expect(200);
    expect(res.body).toEqual({
      data: { resetAt: data.settings[0]!.createdAt.toISOString() },
    });
  });

  it("asks for the confirm phrase before a demo reset", async () => {
    await send(admin, "post", "/admin/demo/reset", {}).expect(422);
    await send(admin, "post", "/admin/demo/reset", {
      confirm: "reset",
    }).expect(422);
    const someone = await buyer();
    await send(someone.jar, "post", "/admin/demo/reset", {
      confirm: "RESET",
    }).expect(403);
  });
});

describe("admin audit log", () => {
  it("names actions after their route", () => {
    expect(actionOf("POST", "/admin/products/:id/approve")).toEqual({
      action: "products.approve",
      entity: "products",
    });
    expect(actionOf("PATCH", "/admin/users/:id").action).toBe("users.update");
    expect(actionOf("POST", "/admin/banners").action).toBe("banners.create");
    expect(actionOf("POST", "/admin/demo/reset").action).toBe("demo.reset");
    expect(
      actionOf("POST", "/admin/products/:id/colors/:value/reject").action,
    ).toBe("products.colors.reject");
  });

  it("logs every admin write that worked, never reads or failures", async () => {
    expect((await audit()).meta).toMatchObject({ total: 0, empty: true });
    await send(admin, "patch", "/admin/settings", { shippingFee: 700 }).expect(
      200,
    );
    await send(admin, "patch", "/admin/settings", { shippingFee: -1 }).expect(
      422,
    );
    await send(admin, "get", "/admin/settings", {}).expect(200);
    const { data: rows } = await audit();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      action: "settings.update",
      entity: "settings",
      entityId: null,
      changes: [{ field: "shippingFee", from: 500, to: 700 }],
    });
  });

  it("names the record and keeps only what changed, never secrets", async () => {
    const banner = await Banner.create({
      placement: "home",
      image: { en: "/uploads/banner/a.webp" },
      link: "/deals",
      title: { en: "Summer sale" },
      order: 0,
      isActive: true,
    });
    await send(admin, "patch", `/admin/banners/${String(banner._id)}`, {
      isActive: false,
    }).expect(204);
    const person = await createUser({ email: "someone@example.com" });
    await send(admin, "patch", `/admin/users/${String(person._id)}`, {
      status: "deactivated",
    }).expect(204);
    await settleAfterResponse();
    const { data: rows } = await audit();
    expect(rows.map((r) => [r.target, r.changes])).toEqual([
      [person.name, [{ field: "status", from: "active", to: "deactivated" }]],
      [{ en: "Summer sale" }, [{ field: "isActive", from: true, to: false }]],
    ]);
  });

  it("filters by who did it and by words of the action", async () => {
    await send(admin, "patch", "/admin/settings", { shippingFee: 700 });
    await mongoose.connection.collection("auditlogs").insertOne({
      actorId: "auto",
      action: "withdrawals.approve",
      entity: "withdrawals",
      entityId: null,
      target: null,
      changes: [],
      at: new Date(),
    });
    const auto = await audit("?actor=auto");
    expect(auto.data.map((r) => r.actor)).toEqual(["auto"]);
    const people = await audit("?actor=people");
    expect(people.data.map((r) => r.action)).toEqual(["settings.update"]);
    const words = await audit("?q=withdrawals%20approve");
    expect(words.data.map((r) => r.action)).toEqual(["withdrawals.approve"]);
    await send(admin, "get", "/admin/audit-log?actor=bots", {}).expect(422);
  });
});
