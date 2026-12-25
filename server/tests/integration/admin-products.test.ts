import mongoose, { Types } from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { buildDemoData, insertDemoData } from "../../seed/demo.js";
import { createApp } from "../../src/app.js";
import { settleAfterResponse } from "../../src/lib/after-response.js";
import type {
  AdminProduct,
  AdminProductRow,
} from "../../src/modules/admin/admin.types.js";
import { Offer } from "../../src/modules/catalog/offer.model.js";
import type { PublicProductDetail } from "../../src/modules/catalog/product-detail.types.js";
import { Product } from "../../src/modules/catalog/product.model.js";
import { Variant } from "../../src/modules/catalog/variant.model.js";
import { Notification } from "../../src/modules/notifications/notification.model.js";
import type {
  CategoryForm,
  Submission,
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
const vendora = data.stores.find((s) => s.isPlatform)!;
/** A phone: color and storage axes. */
const phone = data.products.find(
  (p) => p.variantAxes.join() === "color,storage",
)!;
const leaf = data.categories.find((c) => c._id.equals(phone.categoryId))!;
const brand = data.brands.find((b) => b._id.equals(phone.brandId))!;

const send = (
  jar: Partial<Jar>,
  method: "get" | "post" | "patch",
  path: string,
  body?: object,
) =>
  request(app)
    [method](`/api/v1${path}`)
    .set("Origin", APP_ORIGIN)
    .set("Cookie", cookieHeader(jar))
    .set("X-CSRF-Token", jar.csrf_token ?? "")
    .send(body);
const dataOf = <T>(res: { body: unknown }) => (res.body as { data: T }).data;

let jar: Jar;
let admin: Jar;
let sellerId: Types.ObjectId;
let storeId: Types.ObjectId;
let form: CategoryForm;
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
  sellerId = user._id;
  await User.updateOne({ _id: user._id }, { storeId });
  jar = await signIn(app, "new@example.com");
  await createUser({ email: "boss@example.com", role: "admin" });
  admin = await signIn(app, "boss@example.com");
  form = dataOf<CategoryForm>(
    await send(admin, "get", `/admin/categories/${leaf.slug}/form`).expect(200),
  );
});

const specsOf = (f: CategoryForm) =>
  Object.fromEntries(
    f.specs
      .filter((s) => s.required)
      .map((s) => [
        s.key,
        s.type === "number"
          ? (s.min ?? 1)
          : s.type === "boolean"
            ? true
            : s.type === "multiselect"
              ? [s.options[0]!.value]
              : s.type === "text"
                ? "Something"
                : s.options[0]!.value,
      ]),
  );

const IMAGE = `/api/v1/uploads/${crypto.randomUUID()}.webp`;
const offer = { price: 59_900, stock: 4, warrantyMonths: 12, shipsInDays: 2 };

const body = (more: object = {}) => {
  const storage = form.axes.find((a) => a.key === "storage")!.options[0]!;
  const color = form.axes.find((a) => a.key === "color")!.options[0]!;
  return {
    category: leaf.slug,
    brand: brand.slug,
    title: { en: "Zentrix Orbit 7 Mini" },
    description: {
      en: "A small phone with a big battery and a bright screen.",
    },
    images: [IMAGE],
    specs: specsOf(form),
    colors: [{ name: "Forest Green", hex: "#2e6b4f" }],
    colorImages: { [color.value]: IMAGE, "Forest Green": IMAGE },
    variants: [
      { attrs: { color: color.value, storage: storage.value }, ...offer },
      { attrs: { color: "Forest Green", storage: storage.value }, ...offer },
    ],
    ...more,
  };
};

/** A seller's submission, waiting. */
async function submit(more: object = {}) {
  const res = await send(jar, "post", "/seller/products", {
    ...body(more),
    different: true,
  }).expect(201);
  return dataOf<{ id: string; slug: string }>(res);
}

const rows = async (status = "pending") =>
  dataOf<AdminProductRow[]>(
    await send(admin, "get", `/admin/products?status=${status}`).expect(200),
  );

describe("admin products", () => {
  it("need an admin", async () => {
    await request(app)
      .get("/api/v1/admin/products")
      .set("Origin", APP_ORIGIN)
      .expect(401);
    await send(jar, "get", "/admin/products").expect(403);
    const { id } = await submit();
    await send(jar, "post", `/admin/products/${id}/approve`).expect(403);
  });

  it("approves a seller's submission: it goes live with its offers", async () => {
    const { id, slug } = await submit();
    const row = (await rows()).find((r) => r.id === id);
    expect(row).toMatchObject({
      status: "pending",
      by: { name: "New Shop" },
      offerCount: 0,
    });
    const res = await send(admin, "get", "/admin/products").expect(200);
    const { counts } = (
      res.body as { meta: { counts: Record<string, number> } }
    ).meta;
    expect(counts.pending).toBe(
      await Product.countDocuments({ status: "pending" }),
    );

    const review = dataOf<AdminProduct>(
      await send(admin, "get", `/admin/products/${id}`).expect(200),
    );
    expect(review.category.at(-1)).toBe(leaf.name.en);
    expect(review.colors.map((c) => c.label)).toContain("Forest Green");
    expect(review.offers).toMatchObject({ variants: 2, price: 59_900 });
    expect(review.languages).toEqual(["en"]);
    expect(review.specs.length).toBe(form.specs.length);

    await send(admin, "post", `/admin/products/${id}/approve`).expect(204);
    await send(admin, "post", `/admin/products/${id}/approve`).expect(409);
    expect(
      await Offer.countDocuments({ productId: id, status: "active" }),
    ).toBe(2);
    const product = await Product.findById(id).lean();
    expect(product!.stats).toMatchObject({ minPrice: 59_900, sellerCount: 1 });

    const detail = dataOf<PublicProductDetail>(
      await request(app).get(`/api/v1/products/${slug}`).expect(200),
    );
    // The seller's color shows with its own name and hex.
    expect(detail.axes.find((a) => a.key === "color")!.options).toContainEqual({
      value: "forest-green",
      label: "Forest Green",
      hex: "#2E6B4F",
    });

    await settleAfterResponse();
    expect(
      await Notification.findOne({ userId: sellerId }).lean(),
    ).toMatchObject({ type: "product.approved", link: "/seller/products" });
    expect((await rows()).map((r) => r.id)).not.toContain(id);
  });

  it("filters by words and by the store that sent it", async () => {
    const { id } = await submit();
    const get = async (query: string) =>
      (await send(admin, "get", `/admin/products?${query}`).expect(200))
        .body as {
        data: AdminProductRow[];
        meta: { counts: Record<string, number>; stores: { id: string }[] };
      };
    const found = await get("q=orbit%20mini");
    expect(found.data.map((r) => r.id)).toEqual([id]);
    expect(found.meta.counts.approved).toBe(0);
    expect(found.meta.stores.map((st) => st.id)).toContain(String(storeId));
    expect(
      (await get(`store=${String(storeId)}`)).data.map((r) => r.id),
    ).toEqual([id]);
    expect((await get("store=admin")).data.map((r) => r.id)).not.toContain(id);
    await send(admin, "get", "/admin/products?store=nope").expect(422);
  });

  it("undoes a decision: back to review, offers waiting again", async () => {
    const { id } = await submit();
    await send(admin, "post", `/admin/products/${id}/reopen`).expect(409);
    await send(admin, "post", `/admin/products/${id}/approve`).expect(204);
    await send(admin, "post", `/admin/products/${id}/reopen`).expect(204);
    expect(await Product.findById(id).lean()).toMatchObject({
      status: "pending",
    });
    expect(
      await Offer.countDocuments({ productId: id, status: "pending" }),
    ).toBe(2);
    await send(admin, "post", `/admin/products/${id}/reject`, {
      reason: "Use a photo of the phone itself",
    }).expect(204);
    await send(admin, "post", `/admin/products/${id}/reopen`).expect(204);
    const back = await Product.findById(id).lean();
    expect(back!.status).toBe("pending");
    expect(back!.rejectReason).toBeUndefined();
  });

  it("rejects with a reason the seller sees; the offers keep waiting", async () => {
    const { id } = await submit();
    await send(admin, "post", `/admin/products/${id}/reject`, {}).expect(422);
    await send(admin, "post", `/admin/products/${id}/reject`, {
      reason: "Use a photo of the phone itself",
    }).expect(204);
    const [mine] = dataOf<Submission[]>(
      await send(jar, "get", "/seller/products").expect(200),
    );
    expect(mine).toMatchObject({
      status: "rejected",
      reason: "Use a photo of the phone itself",
    });
    expect(
      await Offer.countDocuments({ productId: id, status: "pending" }),
    ).toBe(2);
    expect((await rows("rejected")).map((r) => r.id)).toContain(id);
    await send(admin, "post", `/admin/products/${id}/approve`).expect(409);
  });

  it("hides a live product and shows it again", async () => {
    const id = String(phone._id);
    await send(admin, "post", `/admin/products/${id}/unhide`).expect(409);
    await send(admin, "post", `/admin/products/${id}/hide`).expect(204);
    await request(app).get(`/api/v1/products/${phone.slug}`).expect(404);
    expect((await rows("hidden")).map((r) => r.id)).toEqual([id]);
    await send(admin, "post", `/admin/products/${id}/unhide`).expect(204);
    await request(app).get(`/api/v1/products/${phone.slug}`).expect(200);
  });

  it("creates an admin's product live, with Vendora's offers", async () => {
    const res = await send(admin, "post", "/admin/products", {
      ...body(),
      different: true,
    }).expect(201);
    const { id, status } = dataOf<{ id: string; status: string }>(res);
    expect(status).toBe("approved");
    const product = await Product.findById(id).lean();
    expect(product!.createdBy.storeId).toBeNull();
    expect(
      await Offer.find({ productId: id }).select("storeId status").lean(),
    ).toEqual([
      expect.objectContaining({ storeId: vendora._id, status: "active" }),
      expect.objectContaining({ storeId: vendora._id, status: "active" }),
    ]);
    await send(jar, "post", "/admin/products", body()).expect(403);
  });

  it("edits a product's own fields, checked as a submission", async () => {
    const id = String(phone._id);
    const edit = {
      brand: brand.slug,
      title: { en: "Renamed phone" },
      description: { en: "A new description, long enough to pass." },
      images: [IMAGE],
      specs: specsOf(form),
    };
    await send(admin, "patch", `/admin/products/${id}`, {
      ...edit,
      specs: { nope: "x" },
    }).expect(422);
    await send(admin, "patch", `/admin/products/${id}`, edit).expect(204);
    const product = await Product.findById(id).lean();
    expect(product!.title).toEqual({ en: "Renamed phone" });
    expect(product!.searchText).toContain("renamed");
  });

  it("replaces a color's photo and keeps the other colors'", async () => {
    const id = String(phone._id);
    const before = await Variant.find({ productId: phone._id }).lean();
    const [first, ...rest] = [...new Set(before.map((v) => v.attrs.color!))];
    const photoOf = (
      color: string,
      p: { images: { url: string }[] },
      vs: typeof before,
    ) => p.images[vs.find((v) => v.attrs.color === color)!.image!]!.url;
    const old = (await Product.findById(id).lean())!;
    const PHOTO = `/api/v1/uploads/${crypto.randomUUID()}.webp`;
    await send(admin, "patch", `/admin/products/${id}`, {
      brand: brand.slug,
      title: old.title,
      description: old.description,
      images: [IMAGE],
      specs: old.specs,
      colorImages: { [first!]: PHOTO },
    }).expect(204);
    const after = await Variant.find({ productId: phone._id }).lean();
    const product = (await Product.findById(id).lean())!;
    expect(product.images[0]).toEqual({ url: IMAGE });
    expect(photoOf(first!, product, after)).toBe(PHOTO);
    for (const color of rest) {
      expect(photoOf(color, product, after)).toBe(photoOf(color, old, before));
    }
    await send(admin, "patch", `/admin/products/${id}`, {
      brand: brand.slug,
      title: old.title,
      description: old.description,
      images: [IMAGE],
      specs: old.specs,
      colorImages: { nope: PHOTO },
    }).expect(422);
  });

  it("approves or rejects a seller color on a live product", async () => {
    const storage = (await Variant.findOne({ productId: phone._id }).lean())!
      .attrs.storage!;
    const add = async (name: string, hex: string) => {
      const { id: variantId } = dataOf<{ id: string }>(
        await send(
          jar,
          "post",
          `/seller/products/${String(phone._id)}/variants`,
          {
            attrs: { storage },
            color: { name, hex },
            image: IMAGE,
          },
        ).expect(201),
      );
      await send(jar, "post", "/seller/offers", {
        offers: [{ variantId, ...offer }],
      }).expect(201);
      return variantId;
    };
    const green = await add("Forest Green", "#2e6b4f");
    const pink = await add("Bubble Pink", "#f7a1c4");
    const row = (await rows()).find((r) => r.id === String(phone._id));
    expect(row).toMatchObject({ newColors: 2, by: { name: "New Shop" } });

    const path = `/admin/products/${String(phone._id)}/colors`;
    await send(admin, "post", `${path}/forest-green/approve`).expect(204);
    await send(admin, "post", `${path}/forest-green/approve`).expect(404);
    expect(await Offer.findOne({ variantId: green }).lean()).toMatchObject({
      status: "active",
    });
    // Undo puts it back in review with its offer.
    await send(admin, "post", `${path}/forest-green/reopen`).expect(204);
    expect(await Offer.findOne({ variantId: green }).lean()).toMatchObject({
      status: "pending",
    });
    await send(admin, "post", `${path}/forest-green/approve`).expect(204);
    await send(admin, "post", `${path}/bubble-pink/reject`).expect(204);
    expect(await Variant.exists({ _id: pink })).toBeNull();
    expect(await Offer.exists({ variantId: pink })).toBeNull();
    expect((await rows()).map((r) => r.id)).not.toContain(String(phone._id));

    // Filters count it under the nearest category color.
    const res = await request(app)
      .get(`/api/v1/products?category=${leaf.slug}`)
      .expect(200);
    expect(JSON.stringify(res.body)).not.toContain("forest-green");
  });

  it("merges a duplicate into a live product", async () => {
    const { id } = await submit();
    await send(admin, "post", `/admin/products/${id}/merge`, {
      intoId: id,
    }).expect(422);
    await send(admin, "post", `/admin/products/${id}/merge`, {
      intoId: String(phone._id),
    }).expect(204);
    const merged = await Product.findById(id).lean();
    expect(merged).toMatchObject({ status: "merged", mergedInto: phone._id });
    const moved = await Offer.find({ storeId }).lean();
    expect(moved.map((o) => [String(o.productId), o.status])).toEqual([
      [String(phone._id), "active"],
      [String(phone._id), "active"],
    ]);
    // The seller color came along.
    const into = await Product.findById(phone._id).lean();
    expect(into!.colors.map((c) => c.value)).toContain("forest-green");
    await request(app).get(`/api/v1/products/${merged!.slug}`).expect(308);
    await send(admin, "post", `/admin/products/${id}/merge`, {
      intoId: String(phone._id),
    }).expect(409);
  });
});
