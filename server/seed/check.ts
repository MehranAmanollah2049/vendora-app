// Self-check of the demo data before it is written (task 0F.4). Returns the
// problems found; empty means the data follows PRD §3.
import { isDeepStrictEqual } from "node:util";

import type { SeedContext } from "./context.js";
import { buildDemoData, type DemoData } from "./demo.js";

const MAX_DEPTH = 3;

export function checkDemoData(ctx: SeedContext): string[] {
  const data = buildDemoData(ctx);
  const problems: string[] = [];
  if (!isDeepStrictEqual(data, buildDemoData(ctx))) {
    problems.push("two runs gave different data");
  }
  problems.push(...checkCategories(data), ...checkRefs(data));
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
