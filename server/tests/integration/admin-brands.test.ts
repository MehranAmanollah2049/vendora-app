import mongoose, { trusted } from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { buildDemoData, insertDemoData } from "../../seed/demo.js";
import { createApp } from "../../src/app.js";
import type { AdminBrand } from "../../src/modules/admin/admin.types.js";
import { Brand } from "../../src/modules/catalog/brand.model.js";
import { Product } from "../../src/modules/catalog/product.model.js";
import { cookieHeader, createUser, signIn, type Jar } from "../helpers/auth.js";
import { useTestDb } from "../helpers/db.js";
import { APP_ORIGIN } from "../setup.js";

useTestDb();
const app = createApp();

const data = buildDemoData({
  now: new Date(),
  adminEmail: "admin@admin.com",
  adminPasswordHash: "unused",
  demoPasswordHash: "unused",
});

const send = (
  jar: Partial<Jar>,
  method: "get" | "post" | "patch" | "delete",
  path: string,
  body?: object,
) =>
  request(app)
    [method](`/api/v1${path}`)
    .set("Origin", APP_ORIGIN)
    .set("Cookie", cookieHeader(jar))
    .set("X-CSRF-Token", jar.csrf_token ?? "")
    .send(body);
type Body = { data: AdminBrand[]; meta: { total: number } };
const featured = async () =>
  (
    await Brand.find({ featuredOrder: trusted({ $gt: 0 }) })
      .sort({ featuredOrder: 1 })
      .lean()
  ).map((b) => b.slug);

let admin: Jar;
beforeEach(async () => {
  await insertDemoData(mongoose.connection.db!, data, { priceHistory: false });
  await createUser({ email: "boss@example.com", role: "admin" });
  admin = await signIn(app, "boss@example.com");
});

describe("admin brands", () => {
  it("is for admins only", async () => {
    await send({}, "get", "/admin/brands").expect(401);
    await createUser();
    await send(await signIn(app), "get", "/admin/brands").expect(403);
  });

  it("lists the featured first, then A to Z, with search", async () => {
    const res = await send(admin, "get", "/admin/brands").expect(200);
    const { data: rows, meta } = res.body as Body;
    expect(meta.total).toBe(data.brands.length);
    const top = await featured();
    expect(rows.slice(0, top.length).map((b) => b.slug)).toEqual(top);
    expect(rows[0]!.productCount).toBeGreaterThan(0);

    const name = data.brands[0]!.name.en;
    const found = (
      await send(admin, "get", `/admin/brands?q=${encodeURIComponent(name)}`)
    ).body as Body;
    expect(found.data.some((b) => b.slug === data.brands[0]!.slug)).toBe(true);
  });

  it("creates, edits and deletes a brand; a taken link is 422", async () => {
    const res = await send(admin, "post", "/admin/brands", {
      name: { en: "Nova Sound", fa: "نوا" },
      description: { en: "Speakers." },
    }).expect(201);
    const { id } = (res.body as { data: { id: string } }).data;
    expect(await Brand.findById(id).lean()).toMatchObject({
      slug: "nova-sound",
      isActive: true,
    });
    await send(admin, "post", "/admin/brands", {
      name: { en: "Nova sound" },
    }).expect(422);
    await send(admin, "patch", `/admin/brands/${id}`, {
      isActive: false,
      description: null,
    }).expect(204);
    const after = await Brand.findById(id).lean();
    expect(after!.isActive).toBe(false);
    expect(after!.description).toBeUndefined();
    await send(admin, "delete", `/admin/brands/${id}`).expect(204);
    expect(await Brand.exists({ _id: id })).toBeNull();
  });

  it("refuses to delete a brand products use", async () => {
    const used = await Product.findOne().select("brandId").lean();
    await send(
      admin,
      "delete",
      `/admin/brands/${String(used!.brandId)}`,
    ).expect(409);
  });

  it("features, moves and unfeatures, keeping the row numbered", async () => {
    // The demo features 16: make room first.
    const last = (await featured()).at(-1)!;
    const lastId = data.brands.find((b) => b.slug === last)!._id;
    await send(admin, "patch", `/admin/brands/${String(lastId)}`, {
      featuredOrder: null,
    }).expect(204);
    const top = await featured();
    const other = data.brands.find(
      (b) => !top.includes(b.slug) && b.slug !== last,
    )!;
    const id = String(other._id);
    await send(admin, "patch", `/admin/brands/${id}`, {
      featuredOrder: 1,
    }).expect(204);
    expect(await featured()).toEqual([other.slug, ...top]);
    await send(admin, "patch", `/admin/brands/${id}`, {
      featuredOrder: 16,
    }).expect(204);
    expect(await featured()).toEqual([...top, other.slug]);
    await send(admin, "patch", `/admin/brands/${id}`, {
      featuredOrder: null,
    }).expect(204);
    expect(await featured()).toEqual(top);
    const orders = (
      await Brand.find({ featuredOrder: trusted({ $gt: 0 }) }).lean()
    ).map((b) => b.featuredOrder);
    expect(orders.sort((a, b) => a! - b!)).toEqual(top.map((_, i) => i + 1));
  });

  it("refuses a 17th featured brand", async () => {
    const rest = data.brands.slice(0, 17);
    await Brand.updateMany({}, { $unset: { featuredOrder: 1 } });
    for (const [i, b] of rest.slice(0, 16).entries()) {
      await Brand.updateOne({ _id: b._id }, { $set: { featuredOrder: i + 1 } });
    }
    const res = await send(
      admin,
      "patch",
      `/admin/brands/${String(rest[16]!._id)}`,
      {
        featuredOrder: 3,
      },
    );
    expect(res.status).toBe(409);
    expect((res.body as { error: { code: string } }).error.code).toBe(
      "FEATURED_FULL",
    );
  });
});
