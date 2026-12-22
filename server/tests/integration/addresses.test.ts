import mongoose from "mongoose";
import request from "supertest";
import { describe, expect, it } from "vitest";

import { buildDemoData } from "../../seed/demo.js";
import { createApp } from "../../src/app.js";
import { Address } from "../../src/modules/addresses/address.model.js";
import { LOCALES } from "../../src/lib/locale.js";
import { listCities } from "../../src/modules/geo/geo.service.js";
import { cookieHeader, createUser, signIn, type Jar } from "../helpers/auth.js";
import { useTestDb } from "../helpers/db.js";
import { APP_ORIGIN } from "../setup.js";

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

describe("saving an address", () => {
  const body = { ...place, isDefault: false };
  const send = (jar: Jar, method: "post" | "patch", path: string, b: object) =>
    request(app)
      [method](`/api/v1${path}`)
      .set("Origin", APP_ORIGIN)
      .set("Cookie", cookieHeader(jar))
      .set("X-CSRF-Token", jar.csrf_token)
      .send(b);
  const idOf = (res: request.Response) =>
    (res.body as { data: { id: string } }).data.id;

  it("adds, and moves the default to the new one", async () => {
    const me = await createUser();
    const jar = await signIn(app);
    const first = await send(jar, "post", "/addresses", {
      ...body,
      isDefault: true,
    }).expect(201);
    const second = await send(jar, "post", "/addresses", {
      ...body,
      label: "Work",
      postalCode: "44001",
      isDefault: true,
    }).expect(201);
    expect(second.body).toEqual({
      data: {
        ...body,
        id: idOf(second),
        label: "Work",
        line2: null,
        postalCode: "44001",
        isDefault: true,
      },
    });
    const defaults = await Address.find({ userId: me._id, isDefault: true });
    expect(defaults.map((a) => a.id)).toEqual([idOf(second)]);
    // And back, by editing.
    await send(jar, "patch", `/addresses/${idOf(first)}`, {
      ...body,
      isDefault: true,
    }).expect(200);
    expect((await Address.findById(idOf(second)))!.isDefault).toBe(false);
  });

  it("edits every field, clearing the optional ones left out", async () => {
    const me = await createUser();
    const jar = await signIn(app);
    const { id } = await Address.create({
      ...place,
      userId: me._id,
      line2: "Apt 4",
      postalCode: "44001",
      isDefault: true,
    });
    const res = await send(jar, "patch", `/addresses/${id}`, {
      ...body,
      city: "Duhok",
    }).expect(200);
    expect((res.body as { data: object }).data).toMatchObject({
      city: "Duhok",
      line2: null,
      postalCode: null,
      isDefault: false,
    });
  });

  it("keeps one default when two are added at once", async () => {
    await Address.syncIndexes();
    const me = await createUser();
    const jar = await signIn(app);
    const add = () =>
      send(jar, "post", "/addresses", { ...body, isDefault: true });
    const both = await Promise.all([add(), add()]);
    expect(both.map((r) => r.status)).toEqual([201, 201]);
    expect(
      await Address.countDocuments({ userId: me._id, isDefault: true }),
    ).toBe(1);
  });

  it("never touches someone else's", async () => {
    await createUser();
    const other = await createUser({ email: "other@example.com" });
    const theirs = await Address.create({
      ...place,
      userId: other._id,
      isDefault: true,
    });
    const jar = await signIn(app);
    await send(jar, "patch", `/addresses/${theirs.id}`, body).expect(404);
    await send(jar, "post", "/addresses", { ...body, isDefault: true });
    expect((await Address.findById(theirs._id))!.isDefault).toBe(true);
  });

  it("stops at 10", async () => {
    const me = await createUser();
    await Address.create(
      Array.from({ length: 10 }, () => ({ ...place, userId: me._id })),
    );
    const jar = await signIn(app);
    await send(jar, "post", "/addresses", body).expect(409);
  });

  it("refuses bad input and guests", async () => {
    await createUser();
    const jar = await signIn(app);
    const res = await send(jar, "post", "/addresses", {
      ...body,
      phone: "0750 000 0101",
      country: "XX",
      city: " ",
      location: { lat: 91, lng: 0 },
      userId: "someone",
    }).expect(422);
    expect(
      Object.keys(
        (res.body as { error: { details: { fields: object } } }).error.details
          .fields,
      ).sort(),
    ).toEqual(["city", "country", "location.lat", "phone", "userId"]);
    await request(app)
      .post("/api/v1/addresses")
      .set("Origin", APP_ORIGIN)
      .send(body)
      .expect(401);
  });
});

describe("deleting an address and setting the default", () => {
  const call = (jar: Jar, method: "post" | "delete", path: string) =>
    request(app)
      [method](`/api/v1${path}`)
      .set("Origin", APP_ORIGIN)
      .set("Cookie", cookieHeader(jar))
      .set("X-CSRF-Token", jar.csrf_token);
  const defaults = async () =>
    (await Address.find({ isDefault: true })).map((a) => a.label);

  it("moves the default to the one set", async () => {
    const me = await createUser();
    const [home, work] = await Address.create([
      { ...place, userId: me._id, isDefault: true },
      { ...place, userId: me._id, label: "Work" },
    ]);
    const jar = await signIn(app);
    const res = await call(
      jar,
      "post",
      `/addresses/${work!.id}/default`,
    ).expect(200);
    expect(res.body).toMatchObject({
      data: { label: "Work", isDefault: true },
    });
    expect(await defaults()).toEqual(["Work"]);
    await call(jar, "post", `/addresses/${home!.id}/default`).expect(200);
    await call(jar, "post", `/addresses/${home!.id}/default`).expect(200);
    expect(await defaults()).toEqual(["Home"]);
  });

  it("passes the default to the oldest one left", async () => {
    const me = await createUser();
    const [home, other] = await Address.create([
      { ...place, userId: me._id, label: "Work" },
      { ...place, userId: me._id, isDefault: true },
      { ...place, userId: me._id, label: "Other" },
    ]).then((all) => [all[1], all[2]]);
    const jar = await signIn(app);
    await call(jar, "delete", `/addresses/${other!.id}`).expect(204);
    expect(await defaults()).toEqual(["Home"]);
    await call(jar, "delete", `/addresses/${home!.id}`).expect(204);
    expect(await defaults()).toEqual(["Work"]);
    expect(await Address.countDocuments()).toBe(1);
  });

  it("never touches someone else's", async () => {
    await createUser();
    const other = await createUser({ email: "other@example.com" });
    const theirs = await Address.create({ ...place, userId: other._id });
    const jar = await signIn(app);
    await call(jar, "delete", `/addresses/${theirs.id}`).expect(404);
    await call(jar, "post", `/addresses/${theirs.id}/default`).expect(404);
    expect(await Address.findById(theirs._id)).toMatchObject({
      isDefault: false,
    });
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
