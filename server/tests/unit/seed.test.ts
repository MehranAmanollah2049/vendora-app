import { describe, expect, it } from "vitest";

import { checkDemoData } from "../../seed/check.js";
import { buildDemoData } from "../../seed/demo.js";

const ctx = {
  now: new Date("2026-12-15T00:00:00Z"),
  adminEmail: "admin@admin.com",
  adminPasswordHash: "admin-hash",
  demoPasswordHash: "demo-hash",
};

describe("demo seed", () => {
  it("passes its self-check (same data twice, unique inherited keys, refs)", () => {
    expect(checkDemoData(ctx)).toEqual([]);
  });

  it("has the §18.3 shape", () => {
    const data = buildDemoData(ctx);
    const parents = new Set(data.categories.map((c) => String(c.parentId)));
    const leaves = data.categories.filter((c) => !parents.has(String(c._id)));
    expect(data.categories.filter((c) => !c.parentId)).toHaveLength(7);
    expect(leaves).toHaveLength(27);
    expect(data.brands.length).toBeGreaterThanOrEqual(20);
    expect(data.stores).toHaveLength(7);
    expect(data.users.map((u) => u.email)).toEqual(
      expect.arrayContaining([
        "admin@admin.com",
        "mehranamanollah3040@gmail.com",
        "user@example.com",
      ]),
    );
  });

  it("names every category, brand and attribute in all 4 locales", () => {
    const data = buildDemoData(ctx);
    const texts = [
      ...data.brands.map((b) => b.name),
      ...data.categories.flatMap((c) => [
        c.name,
        ...c.attributes.flatMap((a) => [a.name, a.group]),
      ]),
    ];
    for (const text of texts) {
      expect(Object.keys(text).sort()).toEqual(["ar", "ckb", "en", "fa"]);
    }
  });
});
