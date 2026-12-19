import mongoose from "mongoose";
import request from "supertest";
import { describe, expect, it } from "vitest";

import { buildDemoData } from "../../seed/demo.js";
import { createApp } from "../../src/app.js";
import { Address } from "../../src/modules/addresses/address.model.js";
import { LOCALES } from "../../src/lib/locale.js";
import { listCities } from "../../src/modules/geo/geo.service.js";
import { cookieHeader, createUser, signIn } from "../helpers/auth.js";
import { useTestDb } from "../helpers/db.js";

useTestDb();
const app = createApp();

const place = {
  label: "Home",
  recipientName: "Test Person",
  phone: "+9647500000101",
  country: "IQ",
  city: "Erbil",
  line1: "60 Meter St",
  location: { lat: 36.19, lng: 44.01 },
};

describe("GET /addresses", () => {
  it("lists only the caller's own, the default first", async () => {
    const me = await createUser();
    const other = await createUser({ email: "other@example.com" });
    await Address.create([
      { ...place, userId: me._id, label: "Work" },
      { ...place, userId: me._id, isDefault: true, line2: "Apt 4" },
      { ...place, userId: other._id, label: "Theirs", isDefault: true },
    ]);
    const jar = await signIn(app);
    const res = await request(app)
      .get("/api/v1/addresses")
      .set("Cookie", cookieHeader(jar))
      .expect(200);
    expect(res.headers["cache-control"]).toBe("no-store");
    const shared = {
      ...place,
      id: expect.any(String) as string,
      postalCode: null,
    };
    expect(res.body).toEqual({
      data: [
        { ...shared, line2: "Apt 4", isDefault: true },
        { ...shared, label: "Work", line2: null, isDefault: false },
      ],
    });
  });

  it("needs a session", async () => {
    await request(app).get("/api/v1/addresses").expect(401);
  });

  it("allows one default each", async () => {
    await Address.syncIndexes();
    const { _id: userId } = await createUser();
    await Address.create({ ...place, userId, isDefault: true });
    await Address.create({ ...place, userId });
    await expect(
      Address.create({ ...place, userId, isDefault: true }),
    ).rejects.toThrow(/duplicate key/);
  });
});

it("seeded addresses validate through the model, one default each", async () => {
  const { addresses } = buildDemoData({
    now: new Date(),
    adminEmail: "admin@admin.com",
    adminPasswordHash: "unused",
    demoPasswordHash: "unused",
  });
  await mongoose.connection.db!.collection("addresses").insertMany(addresses);
  const loaded = await Address.find();
  for (const address of loaded) await address.validate();
  const owners = new Set(loaded.map((a) => String(a.userId)));
  const defaults = loaded.filter((a) => a.isDefault);
  expect(defaults).toHaveLength(owners.size);
  expect(new Set(defaults.map((a) => String(a.userId)))).toEqual(owners);
});

describe("GET /geo/cities", () => {
  it("answers guests in the page's language", async () => {
    const first = async (locale: string) => {
      const res = await request(app)
        .get("/api/v1/geo/cities")
        .set("Accept-Language", locale)
        .expect(200);
      return (res.body as { data: unknown[] }).data[0];
    };
    expect(await first("en")).toEqual({
      id: "erbil",
      name: "Erbil",
      country: "Iraq",
    });
    expect(await first("ckb")).toEqual({
      id: "erbil",
      name: "هەولێر",
      country: "عێراق",
    });
  });

  it("has unique ids and names every country in every locale", () => {
    for (const locale of LOCALES) {
      const cities = listCities(locale);
      expect(new Set(cities.map((c) => c.id)).size).toBe(cities.length);
      for (const c of cities) expect(c.country).not.toMatch(/^[A-Z]{2}$/);
    }
  });
});
