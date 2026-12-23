import { describe, expect, it } from "vitest";

import type { StoreSettings } from "~/modules/seller/types";

import { formOf, patchOf, problems, withE164 } from "./store-form";

const saved: StoreSettings = {
  id: "s1",
  name: "Morgan Audio",
  slug: "morgan-audio",
  logo: "/api/v1/uploads/a.webp",
  description: { en: "Short", fa: "کوتاه" },
  businessType: "individual",
  returnDays: 14,
  contact: { email: "shop@example.com", phone: "+9647501234567" },
  address: { country: "IQ", city: "Erbil", line1: "100m Street" },
};

describe("store settings form", () => {
  it("sends nothing until something changes", () => {
    expect(patchOf(saved, formOf(saved))).toEqual({});
    // An unchanged short description never blocks a save.
    expect(
      problems(patchOf(saved, { ...formOf(saved), returnDays: 30 })),
    ).toEqual([]);
  });

  it("sends only what changed, trimmed, and whole contact and address", () => {
    const file = new File(["x"], "logo.png");
    const patch = patchOf(saved, {
      ...formOf(saved),
      name: " Morgan Sound ",
      logo: { url: "blob:x", file },
      description: { en: "Headphones and speakers, tested.", fa: "", ar: " " },
      city: "Duhok",
    });
    expect(patch).toEqual({
      name: "Morgan Sound",
      logoFile: file,
      description: { en: "Headphones and speakers, tested." },
      address: { country: "IQ", city: "Duhok", line1: "100m Street" },
    });
    expect(patchOf(saved, { ...formOf(saved), logo: null })).toEqual({
      logo: null,
    });
  });

  it("names the fields the server would refuse", () => {
    const patch = patchOf(saved, {
      ...formOf(saved),
      name: "M",
      description: { en: "Too short" },
      email: "nope",
      phone: "0750",
      line1: "",
    });
    expect(problems(patch)).toEqual([
      "name",
      "description",
      "email",
      "phone",
      "line1",
    ]);
  });

  it("sends the phone with its country code", () => {
    const patch = patchOf(saved, {
      ...formOf(saved),
      phone: "+964 750 999 8877",
    });
    expect(withE164(patch).contact?.phone).toBe("+9647509998877");
  });
});
