import mongoose from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { buildDemoData, insertDemoData } from "../../seed/demo.js";
import { createApp } from "../../src/app.js";
import { Offer } from "../../src/modules/catalog/offer.model.js";
import { Product } from "../../src/modules/catalog/product.model.js";
import type { SellerOffer } from "../../src/modules/seller/seller.types.js";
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
const vendora = data.stores.find((s) => s.isPlatform)!;
const theirs = data.offers.find((o) => !o.storeId.equals(vendora._id))!;
const phone = data.products.find(
  (p) => p.status === "approved" && p.variantAxes.join() === "color,storage",
)!;
const storage = data.variants.find((v) => v.productId.equals(phone._id))!.attrs
  .storage!;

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

let admin: Jar;
beforeEach(async () => {
  await insertDemoData(mongoose.connection.db!, data, { priceHistory: false });
  await createUser({ email: "admin@example.com", role: "admin" });
  admin = await signIn(app, "admin@example.com");
});

describe("Vendora offers (10H)", () => {
  it("is for admins only", async () => {
    await createUser({ email: "buyer@example.com" });
    const buyer = await signIn(app, "buyer@example.com");
    await send(buyer, "get", "/admin/vendora/offers").expect(403);
  });

  it("lists and edits Vendora's offers like a seller, never another store's", async () => {
    const res = await send(admin, "get", "/admin/vendora/offers").expect(200);
    const { data: rows } = res.body as { data: SellerOffer[] };
    const ours = await Offer.find({ storeId: vendora._id })
      .select("_id")
      .lean();
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => ours.some((o) => String(o._id) === r.id))).toBe(
      true,
    );

    const one = rows.find((r) => r.status === "active")!;
    const paused = await send(
      admin,
      "patch",
      `/admin/vendora/offers/${one.id}`,
      {
        status: "paused",
      },
    ).expect(200);
    expect((paused.body as { data: SellerOffer }).data.status).toBe("paused");

    await send(admin, "patch", `/admin/vendora/offers/${String(theirs._id)}`, {
      status: "paused",
    }).expect(404);
    await send(
      admin,
      "delete",
      `/admin/vendora/offers/${String(theirs._id)}`,
    ).expect(404);
  });

  it("sells a new color of its own live at once", async () => {
    const added = await send(
      admin,
      "post",
      `/admin/vendora/products/${String(phone._id)}/variants`,
      {
        attrs: { storage },
        color: { name: "Forest Green", hex: "#2e6b4f" },
        image: `/api/v1/uploads/${crypto.randomUUID()}.webp`,
      },
    ).expect(201);
    const { id } = (added.body as { data: { id: string } }).data;
    const product = await Product.findById(phone._id).lean();
    expect(product!.colors).toContainEqual(
      expect.objectContaining({ value: "forest-green", status: "approved" }),
    );

    await send(admin, "post", "/admin/vendora/offers", {
      offers: [
        {
          variantId: id,
          price: 49_999,
          stock: 5,
          warrantyMonths: 12,
          shipsInDays: 2,
        },
      ],
    }).expect(201);
    const offer = await Offer.findOne({ variantId: id }).lean();
    expect(offer).toMatchObject({ storeId: vendora._id, status: "active" });
  });
});
