import mongoose, { Types } from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { buildDemoData, insertDemoData } from "../../seed/demo.js";
import { createApp } from "../../src/app.js";
import { Offer } from "../../src/modules/catalog/offer.model.js";
import { Product } from "../../src/modules/catalog/product.model.js";
import { Suggestion } from "../../src/modules/catalog/suggestion.model.js";
import { Variant } from "../../src/modules/catalog/variant.model.js";
import type {
  CategoryForm,
  EditableSubmission,
  SellerSuggestion,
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
const phone = data.products.find(
  (p) => p.variantAxes.join() === "color,storage",
)!;
const phoneVariant = data.variants.find((v) => v.productId.equals(phone._id))!;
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

let jar: Jar;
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
  await User.updateOne({ _id: user._id }, { storeId });
  jar = await signIn(app, "new@example.com");
  form = (
    (await send(jar, "get", `/seller/categories/${leaf.slug}`).expect(200))
      .body as { data: CategoryForm }
  ).data;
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
    colorImages: { "Forest Green": IMAGE },
    variants: [
      { attrs: { color: "Forest Green", storage: storage.value }, ...offer },
    ],
    ...more,
  };
};

const submit = async () =>
  (
    (await send(jar, "post", "/seller/products", body()).expect(201)).body as {
      data: { id: string };
    }
  ).data.id;

describe("GET /seller/products", () => {
  it("lists the store's submissions with status, reason and counts", async () => {
    const id = await submit();
    await Product.updateOne(
      { _id: id },
      { status: "rejected", rejectReason: "The photos have a watermark." },
    );
    const res = await send(jar, "get", "/seller/products").expect(200);
    const { data, meta } = res.body as {
      data: Submission[];
      meta: { total: number; counts: object };
    };
    expect(data).toHaveLength(1);
    expect(data[0]).toMatchObject({
      id,
      title: "Zentrix Orbit 7 Mini",
      status: "rejected",
      reason: "The photos have a watermark.",
      offerCount: 0,
    });
    expect(meta).toMatchObject({
      total: 1,
      counts: { submissions: 1, suggestions: 0 },
    });
  });

  it("needs a store and shows another store's submission to nobody", async () => {
    const id = await submit();
    await send({}, "get", "/seller/products").expect(401);
    await createUser({ email: "other@example.com" });
    const otherStore = new Types.ObjectId();
    await Store.collection.insertOne({
      ...seller,
      _id: otherStore,
      name: "Other",
      slug: "other",
    });
    await User.updateOne(
      { email: "other@example.com" },
      { storeId: otherStore },
    );
    const other = await signIn(app, "other@example.com");
    const list = await send(other, "get", "/seller/products").expect(200);
    expect((list.body as { data: unknown[] }).data).toEqual([]);
    await send(other, "get", `/seller/products/${id}`).expect(404);
    await send(other, "patch", `/seller/products/${id}`, body()).expect(404);
  });
});

describe("PATCH /seller/products/:id", () => {
  it("resubmits a rejected product as pending with new variants", async () => {
    const id = await submit();
    await Product.updateOne(
      { _id: id },
      { status: "rejected", rejectReason: "Wrong photos." },
    );
    const editable = (
      (await send(jar, "get", `/seller/products/${id}`).expect(200)).body as {
        data: EditableSubmission;
      }
    ).data;
    expect(editable).toMatchObject({
      status: "rejected",
      reason: "Wrong photos.",
      category: leaf.slug,
      brand: brand.slug,
      colors: [{ name: "Forest Green", hex: "#2E6B4F" }],
      colorImages: { "Forest Green": IMAGE },
      variants: [{ attrs: { color: "Forest Green" }, price: 59_900 }],
    });

    const res = await send(
      jar,
      "patch",
      `/seller/products/${id}`,
      body({ title: { en: "Zentrix Orbit 7 Mini Plus" } }),
    ).expect(200);
    expect((res.body as { data: object }).data).toMatchObject({
      id,
      slug: "zentrix-orbit-7-mini",
      status: "pending",
    });
    const product = (await Product.findById(id).lean())!;
    expect(product.status).toBe("pending");
    expect(product.rejectReason).toBeUndefined();
    expect(product.title.en).toBe("Zentrix Orbit 7 Mini Plus");
    expect(await Variant.countDocuments({ productId: product._id })).toBe(1);
    const offers = await Offer.find({ productId: product._id }).lean();
    expect(offers).toHaveLength(1);
    expect(offers[0]!.status).toBe("pending");
  });

  it("refuses an approved product and checks the input", async () => {
    const id = await submit();
    await send(jar, "patch", `/seller/products/${id}`, {
      ...body(),
      images: [],
    }).expect(422);
    await Product.updateOne({ _id: id }, { status: "approved" });
    const res = await send(jar, "patch", `/seller/products/${id}`, body());
    expect(res.status).toBe(409);
    expect((res.body as { error: { code: string } }).error.code).toBe(
      "INVALID_TRANSITION",
    );
  });
});

describe("POST /seller/products/:id/suggestions", () => {
  const sell = () =>
    send(jar, "post", "/seller/offers", {
      offers: [{ variantId: String(phoneVariant._id), ...offer }],
    }).expect(201);

  it("needs an active offer on the product", async () => {
    const res = await send(
      jar,
      "post",
      `/seller/products/${String(phone._id)}/suggestions`,
      { field: "specs", text: "Battery life should be 30 hours." },
    );
    expect(res.status).toBe(403);
  });

  it("saves one waiting suggestion per field and lists it", async () => {
    await sell();
    const path = `/seller/products/${String(phone._id)}/suggestions`;
    await send(jar, "post", path, { field: "title", text: "ab" }).expect(422);
    await send(jar, "post", path, {
      field: "title",
      text: phone.title.en,
    }).expect(422);
    await send(jar, "post", path, {
      field: "specs",
      text: "Battery life should be 30 hours.",
    }).expect(201);
    const again = await send(jar, "post", path, {
      field: "specs",
      text: "Battery life should be 31 hours.",
    });
    expect(again.status).toBe(409);
    await send(jar, "post", path, {
      field: "title",
      text: `${phone.title.en} 5G`,
    }).expect(201);
    expect(await Suggestion.countDocuments({ storeId })).toBe(2);

    const res = await send(jar, "get", "/seller/suggestions").expect(200);
    const { data, meta } = res.body as {
      data: SellerSuggestion[];
      meta: { counts: object };
    };
    expect(data.map((s) => s.field)).toEqual(["title", "specs"]);
    expect(data[0]).toMatchObject({
      product: { id: String(phone._id) },
      text: `${phone.title.en} 5G`,
      status: "pending",
      reason: null,
    });
    expect(meta.counts).toEqual({ submissions: 0, suggestions: 2 });
    const summary = await send(jar, "get", "/seller/summary").expect(200);
    expect(
      (summary.body as { data: { badges: { products: number } } }).data.badges
        .products,
    ).toBe(2);
  });

  it("is a 404 for a product that isn't live", async () => {
    const id = await submit();
    await send(jar, "post", `/seller/products/${id}/suggestions`, {
      field: "specs",
      text: "Battery life should be 30 hours.",
    }).expect(404);
  });
});
