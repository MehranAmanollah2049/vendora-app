import mongoose, { Types } from "mongoose";
import sharp from "sharp";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { buildDemoData, insertDemoData } from "../../seed/demo.js";
import { createApp } from "../../src/app.js";
import { Offer } from "../../src/modules/catalog/offer.model.js";
import { Product } from "../../src/modules/catalog/product.model.js";
import { Variant } from "../../src/modules/catalog/variant.model.js";
import type {
  CategoryForm,
  ProductHead,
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
/** A phone: color and storage axes. */
const phone = data.products.find(
  (p) => p.variantAxes.join() === "color,storage",
)!;
const leaf = data.categories.find((c) => c._id.equals(phone.categoryId))!;
const top = data.categories.find((c) => c._id.equals(leaf.ancestors[0]))!;
const brand = data.brands.find((b) => b._id.equals(phone.brandId))!;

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

/** Every required spec filled with its first allowed value. */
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

const upload = () => `/api/v1/uploads/${crypto.randomUUID()}.webp`;
const IMAGE = upload();
const FIRST = upload();
const GREEN = upload();
const offer = { price: 59_900, stock: 4, warrantyMonths: 12, shipsInDays: 2 };

/** A phone nobody sells: the first color and storage, and a new color. */
const body = (more: object = {}) => {
  const storage = form.axes.find((a) => a.key === "storage")!.options[0]!;
  const color = form.axes.find((a) => a.key === "color")!.options[0]!;
  return {
    category: leaf.slug,
    brand: brand.slug,
    title: { en: "Zentrix Orbit 7 Mini", fa: "زنتریکس اوربیت ۷ مینی" },
    description: {
      en: "A small phone with a big battery and a bright screen.",
    },
    images: [IMAGE],
    specs: specsOf(form),
    colors: [{ name: "Forest Green", hex: "#2e6b4f" }],
    colorImages: { [color.value]: FIRST, "Forest Green": GREEN },
    variants: [
      { attrs: { color: color.value, storage: storage.value }, ...offer },
      { attrs: { color: "Forest Green", storage: storage.value }, ...offer },
    ],
    ...more,
  };
};

describe("GET /seller/categories/:slug", () => {
  it("answers a leaf's specs, axes and brands", () => {
    expect(form.slug).toBe(leaf.slug);
    expect(form.path.at(-1)).toBe(leaf.name.en);
    expect(form.axes.map((a) => a.key)).toEqual(["color", "storage"]);
    expect(form.axes[0]!.type).toBe("color");
    expect(form.specs.some((s) => s.key === "color")).toBe(false);
    expect(form.brands.map((b) => b.slug)).toContain(brand.slug);
  });

  it("is a 404 for a folder and needs a store", async () => {
    await send(jar, "get", `/seller/categories/${top.slug}`).expect(404);
    await send({}, "get", `/seller/categories/${leaf.slug}`).expect(401);
    await createUser({ email: "buyer@example.com" });
    const buyer = await signIn(app, "buyer@example.com");
    await send(buyer, "get", `/seller/categories/${leaf.slug}`).expect(403);
    await send(buyer, "post", "/seller/products", body()).expect(403);
  });
});

describe("POST /seller/products", () => {
  it("submits a pending product with its variants and pending offers", async () => {
    const res = await send(jar, "post", "/seller/products", body()).expect(201);
    const { data, meta } = res.body as {
      data: { id: string; slug: string; status: string };
      meta: { possibleDuplicates: ProductHead[] };
    };
    expect(data).toMatchObject({
      slug: "zentrix-orbit-7-mini",
      status: "pending",
    });
    expect(meta.possibleDuplicates).toEqual([]);

    const product = (await Product.findById(data.id).lean())!;
    expect(product).toMatchObject({
      status: "pending",
      variantAxes: ["color", "storage"],
      title: { en: "Zentrix Orbit 7 Mini", fa: "زنتریکس اوربیت ۷ مینی" },
      // The gallery, then each color's photo.
      images: [{ url: IMAGE }, { url: FIRST }, { url: GREEN }],
      colors: [
        {
          value: "forest-green",
          label: { en: "Forest Green" },
          hex: "#2E6B4F",
          storeId,
        },
      ],
    });
    expect(product.createdBy.storeId).toEqual(storeId);
    const variants = await Variant.find({ productId: product._id }).lean();
    expect(variants.find((v) => v.attrs.color === "forest-green")!.image).toBe(
      2,
    );
    expect(variants.find((v) => v.attrs.color !== "forest-green")!.image).toBe(
      1,
    );
    const offers = await Offer.find({ productId: product._id }).lean();
    expect(offers).toHaveLength(2);
    expect(
      offers.every((o) => o.status === "pending" && o.storeId.equals(storeId)),
    ).toBe(true);

    // Buyers don't see it before an admin approves it.
    await request(app).get(`/api/v1/products/${data.slug}`).expect(404);
  });

  it("needs a photo of every color the variants use", async () => {
    const res = await send(
      jar,
      "post",
      "/seller/products",
      body({ colorImages: { "Forest Green": GREEN } }),
    ).expect(422);
    const { fields } = (
      res.body as { error: { details: { fields: Record<string, string> } } }
    ).error.details;
    expect(Object.keys(fields)).toEqual([
      `colorImages.${form.axes[0]!.options[0]!.value}`,
    ]);
  });

  it("dry runs find a similar title of the same brand, writing nothing", async () => {
    const same = body({ title: { en: phone.title.en } });
    const res = await send(
      jar,
      "post",
      "/seller/products?dryRun=1",
      same,
    ).expect(200);
    const { data, meta } = res.body as {
      data: null;
      meta: { possibleDuplicates: ProductHead[] };
    };
    expect(data).toBeNull();
    expect(meta.possibleDuplicates.map((p) => p.id)).toContain(
      String(phone._id),
    );
    expect(await Product.exists({ "createdBy.storeId": storeId })).toBeNull();

    const conflict = await send(jar, "post", "/seller/products", same).expect(
      409,
    );
    expect((conflict.body as { error: { code: string } }).error.code).toBe(
      "POSSIBLE_DUPLICATE",
    );
    await send(jar, "post", "/seller/products", {
      ...same,
      different: true,
    }).expect(201);
  });

  it("validates specs, variants, photos and the category", async () => {
    const fields = async (b: object) =>
      (
        (await send(jar, "post", "/seller/products", b).expect(422)).body as {
          error: { details: { fields: Record<string, string> } };
        }
      ).error.details.fields;

    const number = form.specs.find(
      (s) => s.type === "number" && s.max !== null,
    );
    if (number) {
      const bad = await fields(
        body({ specs: { ...specsOf(form), [number.key]: number.max! + 1 } }),
      );
      expect(bad[`specs.${number.key}`]).toMatch(/^Enter a number from/);
    }
    const required = form.specs.find((s) => s.required)!;
    const { [required.key]: _left, ...missing } = specsOf(form);
    expect(
      (await fields(body({ specs: missing })))[`specs.${required.key}`],
    ).toBe("Required");
    expect(
      await fields(
        body({ variants: [{ attrs: { color: "black" }, ...offer }] }),
      ),
    ).toHaveProperty("variants.0.attrs");
    expect(
      await fields(
        body({
          colors: [{ name: form.axes[0]!.options[0]!.label, hex: "#111111" }],
        }),
      ),
    ).toHaveProperty("colors.0.name");
    expect(await fields(body({ category: top.slug }))).toHaveProperty(
      "category",
    );
    expect(
      await fields(body({ images: ["https://evil.example/a.webp"] })),
    ).toHaveProperty("images.0");
  });
});

describe("POST /uploads/images?kind=product", () => {
  const png = (alpha: number, side = 900) =>
    sharp({
      create: {
        width: side,
        height: side,
        channels: 4,
        background: { r: 20, g: 20, b: 20, alpha },
      },
    })
      .composite([
        {
          input: {
            create: {
              width: side / 2,
              height: side / 2,
              channels: 4,
              background: "#d61f3a",
            },
          },
          gravity: "center",
        },
      ])
      .png()
      .toBuffer();
  const upload = (as: Partial<Jar>, file: Buffer) =>
    request(app)
      .post("/api/v1/uploads/images?kind=product")
      .set("Origin", APP_ORIGIN)
      .set("Cookie", cookieHeader(as))
      .set("X-CSRF-Token", as.csrf_token ?? "")
      .attach("file", file, "photo.png");

  it("keeps a cut-out photo's transparency", async () => {
    const res = await upload(jar, await png(0)).expect(201);
    const { url } = (res.body as { data: { url: string } }).data;
    const served = await request(app).get(url).buffer(true).expect(200);
    const meta = await sharp(served.body as Buffer).metadata();
    expect(meta).toMatchObject({ format: "webp", hasAlpha: true, width: 900 });
  });

  it("refuses an opaque or small photo, and buyers", async () => {
    const opaque = await upload(jar, await png(1)).expect(422);
    expect((opaque.body as { error: { code: string } }).error.code).toBe(
      "IMAGE_NOT_TRANSPARENT",
    );
    await upload(jar, await png(0, 400)).expect(422);
    await createUser({ email: "buyer@example.com" });
    const buyer = await signIn(app, "buyer@example.com");
    await upload(buyer, await png(0)).expect(403);
  });
});

describe("POST /translate", () => {
  it("is for sellers and admins, and says when no AI can answer", async () => {
    const res = await send(jar, "post", "/translate", {
      fields: { title: "Small phone" },
    }).expect(503);
    expect((res.body as { error: { code: string } }).error.code).toBe(
      "TRANSLATION_UNAVAILABLE",
    );
    await send(jar, "post", "/translate", { fields: {} }).expect(422);
    await createUser({ email: "buyer@example.com" });
    const buyer = await signIn(app, "buyer@example.com");
    await send(buyer, "post", "/translate", { fields: { a: "b" } }).expect(403);
  });
});
