import mongoose, { Types } from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { buildDemoData, insertDemoData } from "../../seed/demo.js";
import { createApp } from "../../src/app.js";
import { Offer } from "../../src/modules/catalog/offer.model.js";
import type { PublicProductDetail } from "../../src/modules/catalog/product-detail.types.js";
import { Product } from "../../src/modules/catalog/product.model.js";
import { Variant } from "../../src/modules/catalog/variant.model.js";
import type {
  CatalogHit,
  SellProduct,
} from "../../src/modules/seller/seller.types.js";
import { Store } from "../../src/modules/stores/store.model.js";
import { User } from "../../src/modules/users/user.model.js";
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
const seller = data.stores.find((s) => !s.isPlatform)!;
/** A phone: color and storage, and a category color no variant uses. */
const phone = data.products.find((p) => {
  if (p.variantAxes.join() !== "color,storage") return false;
  const used = data.variants.filter((v) => v.productId.equals(p._id));
  return used.length > 1;
})!;
const phoneVariants = data.variants.filter((v) =>
  v.productId.equals(phone._id),
);

const send = (
  jar: Partial<Jar>,
  method: "get" | "post",
  path: string,
  body?: object,
) =>
  request(app)
    [method](`/api/v1${path}`)
    .set("Origin", APP_ORIGIN)
    .set("Cookie", cookieHeader(jar))
    .set("X-CSRF-Token", jar.csrf_token ?? "")
    .send(body);

/** A seller of a new store, and one of a demo store. */
let jar: Jar;
let other: Jar;
let storeId: Types.ObjectId;
beforeEach(async () => {
  await insertDemoData(mongoose.connection.db!, data, { priceHistory: false });
  storeId = new Types.ObjectId();
  await Store.collection.insertOne({
    ...seller,
    _id: storeId,
    name: "New Shop",
    slug: "new-shop",
  });
  const user = await createUser({ email: "new@example.com" });
  await User.updateOne({ _id: user._id }, { storeId });
  jar = await signIn(app, "new@example.com");
  const demo = await createUser({ email: "demo@example.com" });
  await User.updateOne({ _id: demo._id }, { storeId: seller._id });
  other = await signIn(app, "demo@example.com");
});

const offer = (variantId: Types.ObjectId | string, more: object = {}) => ({
  variantId: String(variantId),
  price: 49_999,
  stock: 5,
  warrantyMonths: 12,
  shipsInDays: 2,
  ...more,
});
const view = async (as: Jar = jar) =>
  (
    (await send(as, "get", `/seller/catalog/${String(phone._id)}`).expect(200))
      .body as { data: SellProduct }
  ).data;
const detail = async () =>
  (
    (await request(app).get(`/api/v1/products/${phone.slug}`).expect(200))
      .body as { data: PublicProductDetail }
  ).data;

describe("who may sell", () => {
  it("needs a signed-in person with a store", async () => {
    await send({}, "get", "/seller/catalog?q=phone").expect(401);
    await createUser({ email: "buyer@example.com" });
    const buyer = await signIn(app, "buyer@example.com");
    await send(buyer, "get", "/seller/catalog?q=phone").expect(403);
    await send(buyer, "post", "/seller/offers", {
      offers: [offer(phoneVariants[0]!._id)],
    }).expect(403);
  });
});

describe("GET /seller/catalog", () => {
  it("finds approved products by title words, with what the store sells", async () => {
    const q = phone.title.en.split(" ").slice(0, 2).join(" ");
    const res = await send(jar, "get", `/seller/catalog?q=${q}`).expect(200);
    const hit = (res.body as { data: CatalogHit[] }).data.find(
      (h) => h.id === String(phone._id),
    );
    expect(hit).toMatchObject({
      slug: phone.slug,
      title: phone.title.en,
      variantCount: phoneVariants.length,
      mineCount: 0,
      sellerCount: phone.stats.sellerCount,
    });

    await Product.updateOne({ _id: phone._id }, { status: "pending" });
    const again = await send(jar, "get", `/seller/catalog?q=${q}`).expect(200);
    expect(
      (again.body as { data: CatalogHit[] }).data.map((h) => h.id),
    ).not.toContain(String(phone._id));
  });

  it("narrows to a category and wants 2 letters", async () => {
    const q = phone.title.en.split(" ")[0]!;
    const books = data.categories.find((c) => c.slug === "gold-silver")!;
    const res = await send(
      jar,
      "get",
      `/seller/catalog?q=${q}&category=${books.slug}`,
    ).expect(200);
    expect((res.body as { data: CatalogHit[] }).data).toEqual([]);
    await send(jar, "get", "/seller/catalog?q=a").expect(422);
  });
});

describe("selling an existing variant", () => {
  it("publishes the offer on the product page", async () => {
    const variant = phoneVariants[0]!;
    const res = await send(jar, "post", "/seller/offers", {
      offers: [offer(variant._id, { note: "Sealed box" })],
    }).expect(201);
    expect((res.body as { data: { ids: string[] } }).data.ids).toHaveLength(1);

    const page = await detail();
    const offers = page.variants.find(
      (v) => v.id === String(variant._id),
    )!.offers;
    expect(offers.find((o) => o.store.slug === "new-shop")).toMatchObject({
      price: 49_999,
      stock: 5,
      warrantyMonths: 12,
      shipsInDays: 2,
      note: "Sealed box",
    });
    const mine = (await view()).variants.find(
      (v) => v.id === String(variant._id),
    )!;
    expect(mine.offer).toMatchObject({ price: 49_999, status: "active" });
    const product = await Product.findById(phone._id).lean();
    expect(product!.stats.sellerCount).toBe(phone.stats.sellerCount + 1);

    // One offer per store per variant.
    await send(jar, "post", "/seller/offers", {
      offers: [offer(variant._id)],
    }).expect(409);
  });

  it("checks the sale and takes all offers or none", async () => {
    const [a, b] = phoneVariants;
    const bad = await send(jar, "post", "/seller/offers", {
      offers: [offer(a!._id, { salePrice: 50_000 })],
    }).expect(422);
    expect(bad.body).toMatchObject({
      error: {
        details: {
          fields: { "offers.0.salePrice": expect.any(String) as string },
        },
      },
    });
    await send(jar, "post", "/seller/offers", {
      offers: [offer(a!._id), offer(a!._id)],
    }).expect(422);

    await send(jar, "post", "/seller/offers", {
      offers: [offer(a!._id)],
    }).expect(201);
    await send(jar, "post", "/seller/offers", {
      offers: [offer(b!._id), offer(a!._id)],
    }).expect(409);
    expect(await Offer.countDocuments({ storeId })).toBe(1);

    await send(jar, "post", "/seller/offers", {
      offers: [
        offer(b!._id, {
          salePrice: 39_999,
          saleEndsAt: new Date(Date.now() + 86_400_000).toISOString(),
        }),
      ],
    }).expect(201);
    const sale = await Offer.findOne({ storeId, variantId: b!._id }).lean();
    expect(sale).toMatchObject({ salePrice: 39_999, saleSold: 0 });
  });

  it("answers 404 for a variant of a product not approved", async () => {
    await Product.updateOne({ _id: phone._id }, { status: "hidden" });
    await send(jar, "post", "/seller/offers", {
      offers: [offer(phoneVariants[0]!._id)],
    }).expect(404);
    await send(jar, "get", `/seller/catalog/${String(phone._id)}`).expect(404);
  });
});

describe("POST /seller/products/:id/variants", () => {
  const path = `/seller/products/${String(phone._id)}/variants`;
  const PHOTO = `/api/v1/uploads/${crypto.randomUUID()}.webp`;

  it("adds a variant from the category's options, once", async () => {
    const { axes, variants } = await view();
    const [color, storage] = axes;
    const free = color!.options
      .flatMap((c) =>
        storage!.options.map((s) => ({ color: c.value, storage: s.value })),
      )
      .find(
        (attrs) =>
          !variants.some(
            (v) =>
              v.attrs.color === attrs.color &&
              v.attrs.storage === attrs.storage,
          ),
      )!;
    const res = await send(jar, "post", path, {
      attrs: free,
      image: PHOTO,
    }).expect(201);
    const { id } = (res.body as { data: { id: string } }).data;
    expect((await view()).variants.find((v) => v.id === id)).toMatchObject({
      attrs: free,
      pending: false,
      offer: null,
    });
    await send(jar, "post", path, { attrs: free, image: PHOTO }).expect(409);
    await send(jar, "post", path, {
      attrs: { ...free, storage: "nope" },
    }).expect(422);
    await send(jar, "post", path, { attrs: { color: free.color } }).expect(422);
  });

  it("adds a new color that buyers see only once an admin approves it", async () => {
    const storage = phoneVariants[0]!.attrs.storage!;
    const res = await send(jar, "post", path, {
      attrs: { storage },
      color: { name: "  Forest   Green ", hex: "#2e6b4f" },
      image: PHOTO,
    }).expect(201);
    const { id } = (res.body as { data: { id: string } }).data;
    const product = await Product.findById(phone._id).lean();
    // Its photo joins the product's, and the variant shows it.
    expect(product!.images.at(-1)).toEqual({ url: PHOTO });
    expect((await Variant.findById(id).lean())!.image).toBe(
      product!.images.length - 1,
    );
    expect(product!.colors).toEqual([
      {
        value: "forest-green",
        label: { en: "Forest Green" },
        hex: "#2E6B4F",
        status: "pending",
        storeId,
      },
    ]);
    const mine = await view();
    expect(mine.variants.find((v) => v.id === id)).toMatchObject({
      label: expect.stringContaining("Forest Green") as string,
      hex: "#2E6B4F",
      pending: true,
    });

    await send(jar, "post", "/seller/offers", { offers: [offer(id)] }).expect(
      201,
    );
    expect(
      await Offer.findOne({ storeId, variantId: id }).lean(),
    ).toMatchObject({ status: "pending" });
    expect((await detail()).variants.map((v) => v.id)).not.toContain(id);

    // Another store doesn't see it, and can't take its name.
    expect((await view(other)).variants.map((v) => v.id)).not.toContain(id);
    await send(other, "post", "/seller/offers", { offers: [offer(id)] }).expect(
      404,
    );
    await send(other, "post", path, {
      attrs: { storage },
      color: { name: "forest green", hex: "#000000" },
    }).expect(422);
  });

  it("needs a photo of a color no variant has yet", async () => {
    const res = await send(jar, "post", path, {
      attrs: { storage: phoneVariants[0]!.attrs.storage! },
      color: { name: "Forest Green", hex: "#2e6b4f" },
    }).expect(422);
    expect(
      (res.body as { error: { details: { fields: object } } }).error.details
        .fields,
    ).toHaveProperty("image");
  });

  it("refuses a name the category has, and a bad code", async () => {
    const { axes } = await view();
    const known = axes[0]!.options[0]!.label;
    const storage = phoneVariants[0]!.attrs.storage!;
    await send(jar, "post", path, {
      attrs: { storage },
      color: { name: known.toUpperCase(), hex: "#123456" },
    }).expect(422);
    await send(jar, "post", path, {
      attrs: { storage },
      color: { name: "Mint", hex: "green" },
    }).expect(422);
  });
});
