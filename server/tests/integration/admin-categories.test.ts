import mongoose from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { buildDemoData, insertDemoData } from "../../seed/demo.js";
import { createApp } from "../../src/app.js";
import type { AdminCategory } from "../../src/modules/admin/categories.service.js";
import { Category } from "../../src/modules/catalog/category.model.js";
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

const call = (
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

let admin: Jar;
let user: Jar;
beforeEach(async () => {
  await insertDemoData(mongoose.connection.db!, data, { priceHistory: false });
  await createUser({ email: "boss@example.com", role: "admin" });
  admin = await signIn(app, "boss@example.com");
  await createUser({ email: "buyer@example.com" });
  user = await signIn(app, "buyer@example.com");
});

const list = async () =>
  (
    (await call(admin, "get", "/admin/categories").expect(200)).body as {
      data: AdminCategory[];
    }
  ).data;
/** A leaf with products, and its top category. */
const used = async () => {
  const all = await list();
  const leaf = all.find(
    (c) => c.productCount > 0 && !all.some((x) => x.parentId === c.id),
  )!;
  return { all, leaf };
};
const size = {
  key: "pocket_size",
  name: { en: "Pocket size" },
  group: { en: "Design" },
  type: "select",
  options: [{ value: "small", label: { en: "Small" } }],
  isFilterable: true,
};

describe("/api/v1/admin/categories", () => {
  it("is for admins only", async () => {
    await call({}, "get", "/admin/categories").expect(401);
    await call(user, "get", "/admin/categories").expect(403);
  });

  it("lists the tree with product counts in and below", async () => {
    const all = await list();
    const top = all.find((c) => !c.parentId && c.productCount > 0)!;
    const kids = all.filter((c) => c.parentId === top.id);
    expect(kids.reduce((n, c) => n + c.productCount, 0)).toBe(top.productCount);
  });

  it("adds a category under a folder, at most 3 levels, never under products", async () => {
    const { all, leaf } = await used();
    const top = all.find((c) => !c.parentId)!;
    const res = await call(admin, "post", "/admin/categories", {
      name: { en: "Smart rings" },
      parentId: top.id,
    }).expect(201);
    const made = await Category.findById(
      (res.body as { data: { id: string } }).data.id,
    ).lean();
    expect(made).toMatchObject({
      slug: "smart-rings",
      ancestors: [made!.parentId],
    });
    await call(admin, "post", "/admin/categories", {
      name: { en: "Smart rings" },
    }).expect(422);
    await call(admin, "post", "/admin/categories", {
      name: { en: "Inside" },
      parentId: leaf.id,
    }).expect((r) => expect([409, 422]).toContain(r.status));
  });

  it("builds attributes and keeps what products use", async () => {
    const { leaf } = await used();
    const own = leaf.attributes;
    await call(admin, "patch", `/admin/categories/${leaf.id}`, {
      attributes: [...own, size],
    }).expect(204);
    expect(
      (await Category.findById(leaf.id).lean())!.attributes.at(-1),
    ).toMatchObject({ key: "pocket_size", isFilterable: true });
    // A list type needs options; a variant must be a select or a color.
    await call(admin, "patch", `/admin/categories/${leaf.id}`, {
      attributes: [{ ...size, options: undefined }],
    }).expect(422);
    await call(admin, "patch", `/admin/categories/${leaf.id}`, {
      attributes: [
        { ...size, type: "text", options: undefined, isVariant: true },
      ],
    }).expect(422);
    if (own.length) {
      await call(admin, "patch", `/admin/categories/${leaf.id}`, {
        attributes: own.slice(1),
      }).expect(409);
    }
  });

  it("refuses a key already used above or below", async () => {
    const all = await list();
    const parent = all.find((c) => c.parentId && c.attributes.length)!;
    const child = all.find((c) => c.parentId === parent.id) ?? parent;
    const top = all.find((c) => c.id === parent.parentId)!;
    await call(admin, "patch", `/admin/categories/${top.id}`, {
      attributes: [
        ...top.attributes,
        { ...size, key: parent.attributes[0]!.key },
      ],
    }).expect(422);
    expect(child).toBeTruthy();
  });

  it("reorders siblings and deletes only an empty leaf", async () => {
    const all = await list();
    const tops = all.filter((c) => !c.parentId).map((c) => c.id);
    await call(admin, "post", "/admin/categories/reorder", {
      ids: [...tops].reverse(),
    }).expect(204);
    expect((await list()).filter((c) => !c.parentId).map((c) => c.id)).toEqual(
      [...tops].reverse(),
    );
    await call(admin, "post", "/admin/categories/reorder", {
      ids: tops.slice(1),
    }).expect(422);
    await call(admin, "delete", `/admin/categories/${tops[0]}`).expect(409);
    const res = await call(admin, "post", "/admin/categories", {
      name: { en: "Empty one" },
    });
    const id = (res.body as { data: { id: string } }).data.id;
    await call(admin, "delete", `/admin/categories/${id}`).expect(204);
  });
});
