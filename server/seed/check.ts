// Self-check of the demo data before it is written (task 0F.4). Returns the
// problems found; empty means the data follows PRD §3.
import { isDeepStrictEqual } from "node:util";

import type { SeedContext } from "./context.js";
import type { AttributeDef } from "./data/categories.js";
import { isOnSale } from "./data/offers.js";
import { TRANSLATED } from "./data/products.js";
import { buildDemoData, type DemoData } from "./demo.js";
import { DAY } from "./ids.js";

const MAX_DEPTH = 3;

export function checkDemoData(ctx: SeedContext): string[] {
  const data = buildDemoData(ctx);
  const problems: string[] = [];
  if (!isDeepStrictEqual(data, buildDemoData(ctx))) {
    problems.push("two runs gave different data");
  }
  problems.push(
    ...checkCategories(data),
    ...checkRefs(data),
    // Submissions are products too: same rules, one shared slug space.
    ...checkProducts({
      ...data,
      products: [...data.products, ...data.submittedProducts],
      variants: [...data.variants, ...data.submittedVariants],
    }),
    ...checkTotals(ctx, data),
    ...checkLedger(data),
    ...checkPendingSales(data),
  );
  return problems;
}

function checkCategories({ categories }: DemoData): string[] {
  const problems: string[] = [];
  const byId = new Map(categories.map((c) => [c._id.toHexString(), c]));
  const slugs = new Set<string>();
  for (const c of categories) {
    if (slugs.has(c.slug)) problems.push(`duplicate category slug ${c.slug}`);
    slugs.add(c.slug);
    if (c.ancestors.length >= MAX_DEPTH) {
      problems.push(`${c.slug} is deeper than ${MAX_DEPTH} levels`);
    }
    // A category inherits its ancestors' attributes; keys must stay unique.
    const keys = [
      ...c.ancestors.map((a) => byId.get(a.toHexString())!),
      c,
    ].flatMap((x) => x.attributes.map((a) => a.key));
    const dup = keys.find((k, i) => keys.indexOf(k) !== i);
    if (dup) problems.push(`${c.slug} inherits attribute key "${dup}" twice`);
    for (const a of c.attributes) {
      if (a.isVariant && a.type !== "select" && a.type !== "color") {
        problems.push(
          `${c.slug}.${a.key}: a variant axis must be select or color`,
        );
      }
    }
  }
  return problems;
}

function checkRefs({ users, stores, categories, brands }: DemoData): string[] {
  const problems: string[] = [];
  const categoryIds = new Set(categories.map((c) => c._id.toHexString()));
  for (const b of brands) {
    for (const id of b.categoryIds) {
      if (!categoryIds.has(id.toHexString())) {
        problems.push(`brand ${b.slug} points to a missing category`);
      }
    }
  }
  if (stores.filter((s) => s.isPlatform).length !== 1) {
    problems.push("there must be exactly one platform store");
  }
  for (const s of stores) {
    if (s.isPlatform) continue;
    const owner = users.find((u) => u._id.equals(s.ownerId));
    if (!owner?.storeId?.equals(s._id)) {
      problems.push(`store ${s.slug} and its owner don't point to each other`);
    }
  }
  return problems;
}

/** A spec or variant value that the attribute accepts (PRD §4.1.1). */
function fits(def: AttributeDef, value: unknown): boolean {
  const options = new Set(def.options?.map((o) => o.value));
  switch (def.type) {
    case "number":
      return (
        typeof value === "number" &&
        Number.isFinite(value) &&
        value >= (def.min ?? -Infinity) &&
        value <= (def.max ?? Infinity)
      );
    case "boolean":
      return typeof value === "boolean";
    case "text":
      return typeof value === "string";
    case "select":
    case "color":
      return typeof value === "string" && options.has(value);
    case "multiselect":
      return (
        Array.isArray(value) &&
        value.length > 0 &&
        (value as unknown[]).every((v) => options.has(v as string))
      );
  }
}

type ProductRules = Pick<DemoData, "categories" | "brands" | "variants"> & {
  products: Omit<DemoData["products"][number], "status" | "createdBy">[];
};

/** Specs and variants follow their leaf category's attributes (task 0G.5). */
function checkProducts({
  categories,
  brands,
  products,
  variants,
}: ProductRules) {
  const problems: string[] = [];
  const byId = new Map(categories.map((c) => [c._id.toHexString(), c]));
  const parents = new Set(categories.map((c) => c.parentId?.toHexString()));
  const brandById = new Map(brands.map((b) => [b._id.toHexString(), b]));
  const slugs = new Set<string>();
  for (const p of products) {
    const at = `product ${p.slug}`;
    if (slugs.has(p.slug)) problems.push(`duplicate ${at}`);
    slugs.add(p.slug);
    const leaf = byId.get(p.categoryId.toHexString());
    if (!leaf || parents.has(leaf._id.toHexString())) {
      problems.push(`${at} is not in a leaf category`);
      continue;
    }
    const brand = brandById.get(p.brandId.toHexString());
    if (!brand) problems.push(`${at} points to a missing brand`);
    else if (!brand.categoryIds.some((c) => c.equals(leaf._id))) {
      problems.push(`${at}: ${brand.slug} does not list ${leaf.slug}`);
    }
    const defs = [
      ...leaf.ancestors.map((a) => byId.get(a.toHexString())!),
      leaf,
    ].flatMap((c) => c.attributes);
    const def = new Map(defs.map((d) => [d.key, d]));
    for (const [key, value] of Object.entries(p.specs)) {
      const d = def.get(key);
      if (!d || d.isVariant) problems.push(`${at}: "${key}" is not a spec`);
      else if (!fits(d, value))
        problems.push(`${at}: bad ${key} ${String(value)}`);
    }
    for (const d of defs) {
      if (d.isRequired && !d.isVariant && !(d.key in p.specs)) {
        problems.push(`${at}: missing required ${d.key}`);
      }
      if (d.isRequired && d.isVariant && !p.variantAxes.includes(d.key)) {
        problems.push(`${at}: missing required axis ${d.key}`);
      }
    }
    for (const axis of p.variantAxes) {
      if (!def.get(axis)?.isVariant)
        problems.push(`${at}: "${axis}" is not a variant axis`);
    }
    const own = variants.filter((v) => v.productId.equals(p._id));
    if (own.length === 0) problems.push(`${at} has no variants`);
    const seen = new Set<string>();
    for (const v of own) {
      const keys = Object.keys(v.attrs);
      if (!isDeepStrictEqual(keys.sort(), [...p.variantAxes].sort())) {
        problems.push(`${at}: variant ${v.sku} has axes ${keys.join(",")}`);
      }
      for (const [axis, value] of Object.entries(v.attrs)) {
        if (!def.get(axis) || !fits(def.get(axis)!, value)) {
          problems.push(`${at}: variant ${v.sku} has bad ${axis} ${value}`);
        }
      }
      const key = JSON.stringify(v.attrs);
      if (seen.has(key)) problems.push(`${at}: duplicate variant ${key}`);
      seen.add(key);
    }
    // Each color shows its own photo (PRD §4.1.1).
    const photoOf = new Map<string, number>();
    for (const v of own) {
      if (!p.images[v.image]) problems.push(`${at}: ${v.sku} has no photo`);
      const color = v.attrs.color;
      if (!color) continue;
      if ((photoOf.get(color) ?? v.image) !== v.image) {
        problems.push(`${at}: ${color} has two photos`);
      }
      photoOf.set(color, v.image);
    }
    if (new Set(photoOf.values()).size !== photoOf.size) {
      problems.push(`${at}: two colors share a photo`);
    }
    // One photo per color, nothing more (owner, 2026-12-25).
    if (p.images.length !== Math.max(1, photoOf.size)) {
      problems.push(
        `${at}: ${p.images.length} photos for ${photoOf.size} colors`,
      );
    }
  }
  return problems;
}

/** Every balance is the sum of its entries (PRD §3.12). */
function checkLedger({ accounts, ledgerEntries }: DemoData): string[] {
  return accounts.flatMap((account) =>
    (["available", "pending"] as const).flatMap((bucket) => {
      const sum = ledgerEntries
        .filter((e) => e.accountId.equals(account._id) && e.bucket === bucket)
        .reduce((total, e) => total + e.amount, 0);
      return sum === account[bucket]
        ? []
        : [`account ${account.owner}: ${bucket} isn't the sum of its entries`];
    }),
  );
}

/** A shipment still on its way holds its sale as pending money, so its store
 * can deliver it: delivering moves exactly that out of pending (9F). */
function checkPendingSales({ shipments, ledgerEntries }: DemoData): string[] {
  return shipments
    .filter((s) => ["paid", "checking", "sending"].includes(s.status))
    .filter(
      (s) =>
        !ledgerEntries.some(
          (e) =>
            e.kind === "sale_pending" &&
            e.bucket === "pending" &&
            e.amount === s.sellerNet &&
            e.ref.shipmentId?.equals(s._id),
        ),
    )
    .map((s) => `shipment ${s._id.toHexString()}: no pending sale to deliver`);
}

/** The amounts PRD §18.3 and task 0G promise. */
function checkTotals(ctx: SeedContext, data: DemoData): string[] {
  const { products, offers, stores, categories, pricePoints, reviews } = data;
  const problems: string[] = [];
  const expect = (ok: boolean, message: string) => {
    if (!ok) problems.push(message);
  };
  const now = ctx.now.getTime();
  const parents = new Set(categories.map((c) => c.parentId?.toHexString()));
  const leaves = categories.filter((c) => !parents.has(c._id.toHexString()));
  expect(
    products.length >= 250 && products.length <= 350,
    `${products.length} products, expected ~300`,
  );
  for (const leaf of leaves) {
    expect(
      products.some((p) => p.categoryId.equals(leaf._id)),
      `leaf ${leaf.slug} has no products`,
    );
  }
  const translated = products.filter(
    (p) => p.title.fa && p.title.ar && p.title.ckb,
  );
  expect(
    translated.length === TRANSLATED,
    `${translated.length} translated products, expected ${TRANSLATED}`,
  );
  for (const s of stores) {
    expect(
      offers.some((o) => o.storeId.equals(s._id)),
      `store ${s.slug} has no offers`,
    );
  }
  const live = offers.filter((o) => o.status === "active");
  expect(
    live.some(
      (o) => isOnSale(o, ctx.now) && o.saleEndsAt!.getTime() - now < DAY,
    ),
    "no sale ends within a day",
  );
  expect(
    live.some((o) => o.stock === 0),
    "no offer is out of stock",
  );
  expect(
    live.some((o) => o.stock > 0 && o.stock < 5),
    "no offer is low on stock",
  );
  for (const o of offers) {
    if (o.salePrice !== undefined && !(o.salePrice < o.price)) {
      problems.push(`offer ${o._id.toHexString()}: sale price not below price`);
    }
  }
  const days = new Set(pricePoints.map((p) => p.day));
  expect(
    days.size >= 26,
    `price history covers ${days.size} days, expected 180 days of weekly points`,
  );
  expect(reviews.length > 0, "no reviews");
  expect(
    products.every((p) => p.stats.inStock === (p.stats.minPrice !== null)),
    "stats.inStock and minPrice disagree",
  );
  expect(
    data.banners.some((b) => b.placement === "home") &&
      data.banners.some((b) => b.placement === "search"),
    "banners missing a placement",
  );
  return problems;
}
