import mongoose from "mongoose";
import sharp from "sharp";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { insertDemoData } from "../../seed/demo.js";
import type { StoreSettings } from "../../src/modules/seller/seller.types.js";
import { Store } from "../../src/modules/stores/store.model.js";
import { User } from "../../src/modules/users/user.model.js";
import { cookieHeader, createUser, signIn, type Jar } from "../helpers/auth.js";
import { app, b, data, send } from "../helpers/checkout.js";
import { useTestDb } from "../helpers/db.js";
import { APP_ORIGIN } from "../setup.js";

useTestDb();
let seller: Jar;
const SELLER = "seller@example.com";

beforeEach(async () => {
  await insertDemoData(mongoose.connection.db!, data, { priceHistory: false });
  const owner = await createUser({ email: SELLER });
  await User.updateOne({ _id: owner._id }, { storeId: b.storeId });
  await Store.updateOne({ _id: b.storeId }, { ownerId: owner._id });
  seller = await signIn(app, SELLER);
});

const settings = (res: { body: unknown }) =>
  (res.body as { data: StoreSettings }).data;
const patch = (body: object, jar = seller) =>
  send(jar, "patch", "/seller/store", body);
const upload = (jar: Jar, file: Buffer) =>
  request(app)
    .post("/api/v1/uploads/images?kind=logo")
    .set("Origin", APP_ORIGIN)
    .set("Cookie", cookieHeader(jar))
    .set("X-CSRF-Token", jar.csrf_token ?? "")
    .attach("file", file, "logo.png");
const png = () =>
  sharp({
    create: { width: 600, height: 400, channels: 3, background: "#d61f3a" },
  })
    .png()
    .toBuffer();

describe("seller store settings", () => {
  it("saves the fields sent, and the public store page shows them", async () => {
    const store = await Store.findById(b.storeId).lean();
    const before = settings(await send(seller, "get", "/seller/store", {}));
    expect(before).toMatchObject({ slug: store!.slug, name: store!.name });

    const logo = (await upload(seller, await png()).expect(201)).body as {
      data: { url: string };
    };
    const description = {
      en: "Headphones and speakers, tested before they ship.",
      fa: "هدفون و اسپیکر",
    };
    const saved = settings(
      await patch({
        name: "Morgan Sound",
        logo: logo.data.url,
        description,
        returnDays: 30,
        businessType: "company",
      }).expect(200),
    );
    expect(saved).toMatchObject({
      name: "Morgan Sound",
      slug: store!.slug,
      logo: logo.data.url,
      description,
      returnDays: 30,
      businessType: "company",
      contact: store!.contact,
    });

    const page = await request(app)
      .get(`/api/v1/stores/${store!.slug}`)
      .set("Accept-Language", "fa")
      .expect(200);
    expect(page.body).toMatchObject({
      data: {
        name: "Morgan Sound",
        logo: logo.data.url,
        description: description.fa,
        returnDays: 30,
        businessType: "company",
      },
    });

    expect(settings(await patch({ logo: null }).expect(200)).logo).toBeNull();
  });

  it("refuses bad fields, a taken name and people without a store", async () => {
    const fields = async (body: object) =>
      Object.keys(
        (
          (await patch(body).expect(422)).body as {
            error: { details: { fields: object } };
          }
        ).error.details.fields,
      );
    expect(await fields({ returnDays: 10 })).toEqual(["returnDays"]);
    expect(await fields({ description: { en: "Too short" } })).toEqual([
      "description.en",
    ]);
    expect(await fields({ logo: "https://evil.example/a.webp" })).toEqual([
      "logo",
    ]);
    await patch({ slug: "other" }).expect(422);
    await patch({}).expect(422);

    const other = data.stores.find((s) => !s._id.equals(b.storeId))!;
    const taken = await patch({ name: other.name.toUpperCase() }).expect(409);
    const error = (
      taken.body as { error: { code: string; details: { fields: object } } }
    ).error;
    expect(error.code).toBe("CONFLICT");
    expect(Object.keys(error.details.fields)).toEqual(["name"]);

    await createUser({ email: "buyer@example.com" });
    const buyer = await signIn(app, "buyer@example.com");
    await send(buyer, "get", "/seller/store", {}).expect(403);
    await patch({ returnDays: 7 }, buyer).expect(403);
    await upload(buyer, await png()).expect(403);
  });
});
