import { describe, expect, it } from "vitest";

import {
  endOfDay,
  formOf,
  inputOf,
  makeCode,
  problems,
  startOfDay,
} from "./code-form";

const now = Date.parse("2026-12-23T15:00:00");
const blank = () => ({ ...formOf(null, now), code: "SHOP-15", value: "15" });

describe("discount code form", () => {
  it("sends a percent code in whole percent and money in cents", () => {
    const form = { ...blank(), max: "30", min: "۵۰", total: "100" };
    expect(Object.values(problems(form)).filter(Boolean)).toEqual([]);
    expect(inputOf(form)).toMatchObject({
      value: 15,
      maxDiscount: 3000,
      minSubtotal: 5000,
      totalLimit: 100,
      perUserLimit: 1,
    });
  });

  it("sends a fixed code in cents, with no cap", () => {
    const form = { ...blank(), type: "fixed" as const, value: "25", max: "9" };
    expect(inputOf(form)).toMatchObject({ value: 2500, maxDiscount: null });
  });

  it("finds each field's problem", () => {
    expect(
      problems({
        ...blank(),
        code: "AB",
        value: "95",
        endsAt: startOfDay(now).toISOString(),
        perUser: "0",
      }),
    ).toMatchObject({
      code: "badCode",
      value: "badPercent",
      endsAt: "badEnd",
      perUser: "badCount",
    });
  });

  it("starts today and never ends, unless an end is picked", () => {
    const form = formOf(null, now);
    expect(new Date(form.startsAt).getHours()).toBe(0);
    expect(inputOf(form).endsAt).toBeNull();
    expect(endOfDay(now).getHours()).toBe(23);
  });

  it("makes a code from the store's name", () => {
    expect(makeCode("Morgan & Co", () => 0.5)).toBe("MORGANCO55");
    expect(makeCode("ک", () => 0)).toBe("SAVE10");
  });
});
