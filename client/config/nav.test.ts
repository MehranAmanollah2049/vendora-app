import { describe, expect, it } from "vitest";

import { pageOf } from "./nav";

describe("pageOf", () => {
  it("marks the page a path belongs to", () => {
    expect(pageOf("/account")).toBe("overview");
    expect(pageOf("/account/dashboard")).toBe("overview");
    expect(pageOf("/account/orders")).toBe("orders");
    expect(pageOf("/account/orders/VD-1")).toBe("orders");
    expect(pageOf("/account/lists/abc")).toBe("lists");
    expect(pageOf("/cart")).toBeUndefined();
  });
});
