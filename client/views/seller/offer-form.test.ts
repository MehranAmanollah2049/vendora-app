import { describe, expect, it } from "vitest";

import type { SellerOffer } from "~/modules/seller/types";

import { formOf, patchOf } from "./offer-form";

const DAY = 86_400_000;
const offer: SellerOffer = {
  id: "o1",
  product: { id: "p1", slug: "p", title: "Phone", image: null },
  variant: { label: "Black", hex: "#000000" },
  price: 50_000,
  salePrice: 45_000,
  saleEndsAt: "2027-01-10T00:00:00.000Z",
  stock: 9,
  reserved: 1,
  warrantyMonths: 12,
  shipsInDays: 2,
  note: null,
  status: "active",
};

describe("patchOf", () => {
  it("sends nothing when nothing changed", () => {
    expect(patchOf(offer, formOf(offer), 0)).toEqual({});
  });

  it("sends only the changed fields, never an untouched stock", () => {
    const form = { ...formOf(offer), price: "550", note: " Sealed " };
    expect(patchOf(offer, form, 0)).toEqual({ price: 55_000, note: "Sealed" });
  });

  it("keeps the sale's end unless another one is picked", () => {
    expect(patchOf(offer, { ...formOf(offer), sale: "400" }, 0)).toEqual({
      salePrice: 40_000,
    });
    expect(patchOf(offer, { ...formOf(offer), saleDays: "14" }, 0)).toEqual({
      salePrice: 45_000,
      saleEndsAt: new Date(14 * DAY).toISOString(),
    });
  });

  it("ends the sale and clears the note", () => {
    const noted = { ...offer, note: "Old" };
    expect(patchOf(noted, { ...formOf(noted), sale: "", note: "" }, 0)).toEqual(
      { salePrice: null, note: null },
    );
  });
});
