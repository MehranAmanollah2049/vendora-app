import mongoose from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { buildDemoData, insertDemoData } from "../../seed/demo.js";
import { createApp } from "../../src/app.js";
import type { PublicComparison } from "../../src/modules/catalog/product-compare.types.js";
import { Product } from "../../src/modules/catalog/product.model.js";
import { useTestDb } from "../helpers/db.js";

useTestDb();
const app = createApp();

const data = buildDemoData({
  now: new Date(),
  adminEmail: "admin@admin.com",
  adminPasswordHash: "unused",
  demoPasswordHash: "unused",
});
const phones = data.categories.find((c) => c.slug === "cell-phones")!;
const [a, b, c] = data.products.filter(
  (p) => p.status === "approved" && p.categoryId.equals(phones._id),
);
const other = data.products.find(
  (p) => p.status === "approved" && !p.categoryId.equals(phones._id),
)!;

const compare = (products: { _id: unknown }[], locale = "en") =>
  request(app)
    .get("/api/v1/products/compare")
    .query({ ids: products.map((p) => String(p._id)).join(",") })
    .set("Accept-Language", locale);

beforeEach(() =>
  insertDemoData(mongoose.connection.db!, data, { priceHistory: false }),
);

describe("GET /products/compare", () => {
  it("gives the products in the asked order, for everyone and cached", async () => {
    await Product.updateOne(
      { _id: a!._id },
      {
        reviewSummary: {
          text: { en: "Good" },
          pros: [{ en: "Camera", fa: "دوربین" }],
          con: { en: "Heavy" },
          count: 3,
          madeAt: new Date(),
        },
      },
    );
    const res = await compare([b!, a!], "fa").expect(200);
    expect(res.headers["cache-control"]).toContain("public");
    const { category, products, groups } = (
      res.body as { data: PublicComparison }
    ).data;
    expect(category).toEqual({ slug: phones.slug, name: phones.name.fa });
    expect(products.map((p) => p.id)).toEqual([String(b!._id), String(a!._id)]);
    // Persian where it is there, else English.
    expect(products[1]).toMatchObject({
      pros: ["دوربین"],
      con: "Heavy",
      sales30d: a!.stats.sales30d,
      category,
    });
    expect(products[0]).toMatchObject({ pros: [], con: null });
    const attributes = groups.flatMap((g) => g.attributes);
    expect(attributes.find((x) => x.key === "battery")?.better).toBe("higher");
    expect(attributes.find((x) => x.key === "ram")?.better).toBe("higher");
    // Every attribute any of them has, and only those.
    expect(attributes.map((x) => x.key).sort()).toEqual(
      [...new Set(products.flatMap((p) => Object.keys(p.specs)))].sort(),
    );
  });

  it("leaves out what isn't sold any more", async () => {
    await Product.updateOne({ _id: a!._id }, { status: "hidden" });
    const res = await compare([a!, b!, c!]).expect(200);
    expect((res.body as { data: PublicComparison }).data.products).toHaveLength(
      2,
    );
    await compare([a!, b!]).expect(422);
  });

  it("refuses other categories, one product, five and what isn't an id", async () => {
    await compare([a!, other]).expect(422);
    await compare([a!]).expect(422);
    await compare([a!, a!]).expect(422);
    await compare([{ _id: "x" }, a!]).expect(422);
    await compare(data.products.slice(0, 5)).expect(422);
    await request(app).get("/api/v1/products/compare").expect(422);
  });
});
