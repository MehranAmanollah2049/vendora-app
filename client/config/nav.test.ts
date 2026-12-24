import { describe, expect, it } from "vitest";

import { adminPageOf, pageOf, sellerPageOf } from "./nav";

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

describe("sellerPageOf", () => {
  it("marks the seller page a path belongs to", () => {
    expect(sellerPageOf("/seller")).toBe("dashboard");
    expect(sellerPageOf("/seller/dashboard")).toBe("dashboard");
    expect(sellerPageOf("/seller/shipments/abc")).toBe("shipments");
    expect(sellerPageOf("/seller/sell")).toBe("sell");
    expect(sellerPageOf("/seller/store")).toBe("store");
    expect(sellerPageOf("/account")).toBeUndefined();
  });
});

describe("adminPageOf", () => {
  it("marks the admin page a path belongs to", () => {
    expect(adminPageOf("/admin")).toBe("dashboard");
    expect(adminPageOf("/admin/orders/VD-1")).toBe("orders");
    expect(adminPageOf("/admin/discount-codes")).toBe("codes");
    expect(adminPageOf("/seller")).toBeUndefined();
  });
});
