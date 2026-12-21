import request from "supertest";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { createApp } from "../../src/app.js";
import { listCountries } from "../../src/modules/geo/geo.service.js";
import { LOCALES } from "../../src/lib/locale.js";
import { cookieHeader, createUser, signIn } from "../helpers/auth.js";
import { useTestDb } from "../helpers/db.js";

useTestDb();
const app = createApp();

const HOWARD = {
  lat: "37.7886",
  lon: "-122.3967",
  display_name: "500, Howard Street, San Francisco, United States",
  address: {
    house_number: "500",
    road: "Howard Street",
    city: "San Francisco",
    postcode: "94105",
    country_code: "us",
  },
};
const PLACE = {
  name: HOWARD.display_name,
  country: "US",
  city: "San Francisco",
  line1: "Howard Street 500",
  postalCode: "94105",
  location: { lat: 37.7886, lng: -122.3967 },
};

const nominatim = vi.fn<typeof fetch>();
let cookie: string;
beforeEach(async () => {
  nominatim.mockReset();
  nominatim.mockImplementation((url) =>
    Promise.resolve(
      Response.json((url as string).includes("/search?") ? [HOWARD] : HOWARD),
    ),
  );
  await createUser();
  cookie = cookieHeader(await signIn(app));
  vi.stubGlobal("fetch", nominatim);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const get = (path: string) =>
  request(app).get(`/api/v1/geo${path}`).set("Cookie", cookie);

it("finds places, says who asks, and asks once a day", async () => {
  const res = await get("/search?q=500%20Howard").expect(200);
  expect(res.body).toEqual({ data: [PLACE] });
  await get("/search?q=%20500%20%20howard").expect(200);
  expect(nominatim).toHaveBeenCalledTimes(1);
  const [url, init] = nominatim.mock.calls[0]!;
  expect(new URL(url as string).searchParams.get("accept-language")).toBe("en");
  expect(new Headers(init!.headers).get("User-Agent")).toBe(
    "Vendora/1.0 (+http://localhost:3000)",
  );
});

it("names the place under the pin, and none in the sea", async () => {
  const res = await get("/reverse?lat=37.788601&lng=-122.3967").expect(200);
  expect(res.body).toEqual({ data: PLACE });
  await get("/reverse?lat=37.788603&lng=-122.3967").expect(200);
  expect(nominatim).toHaveBeenCalledTimes(1);
  nominatim.mockResolvedValue(Response.json({ error: "Unable to geocode" }));
  const sea = await get("/reverse?lat=0&lng=0").expect(200);
  expect(sea.body).toEqual({ data: null });
});

it("asks at most once a second, and gives up on a long queue", async () => {
  const at: number[] = [];
  nominatim.mockImplementation(() => {
    at.push(Date.now());
    return Promise.resolve(Response.json([]));
  });
  const all = await Promise.all(
    Array.from({ length: 8 }, (_, i) => get(`/search?q=place%20${i}`)),
  );
  expect(all.some((r) => r.status === 503)).toBe(true);
  expect(all.some((r) => r.status === 200)).toBe(true);
  // Timers may fire a little early.
  at.slice(1).forEach((t, i) => expect(t - at[i]!).toBeGreaterThan(900));
}, 15_000);

it("says so when Nominatim is down, and doesn't remember it", async () => {
  nominatim.mockResolvedValueOnce(new Response(null, { status: 500 }));
  const res = await get("/search?q=erbil").expect(503);
  expect(res.body).toMatchObject({ error: { code: "MAP_UNAVAILABLE" } });
  await get("/search?q=erbil").expect(200);
});

it("refuses guests and points off the earth", async () => {
  await request(app).get("/api/v1/geo/search?q=erbil").expect(401);
  await get("/reverse?lat=91&lng=0").expect(422);
  await get("/reverse?lat=&lng=0").expect(422);
  expect(nominatim).not.toHaveBeenCalled();
});

it("names every country in every language, for guests too", async () => {
  await request(app).get("/api/v1/geo/countries").expect(200);
  for (const locale of LOCALES) {
    const countries = listCountries(locale);
    expect(countries).toHaveLength(249);
    for (const c of countries) expect(c.name).not.toMatch(/^[A-Z]{2}$/);
  }
});
