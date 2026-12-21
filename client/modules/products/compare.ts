import type { ComparedProduct, Comparison, ProductSpec } from "./types";

export type CompareRow = {
  key: string;
  name: string;
  /** One per product; `null` when it isn't filled in. */
  specs: (ProductSpec | null)[];
  /** All have the same value. */
  same: boolean;
  /** Per product: it has the strongest value (PRD §12.12). */
  best: boolean[];
};

/** A number to compare by: 12 for "12 GB", 1024 for "1 TB". Options that are
 * amounts have English labels in every language (seed: `label`). */
function amountOf(spec: ProductSpec | null): number | null {
  if (spec?.type === "number") return spec.value;
  if (spec?.type !== "text" || spec.values.length !== 1) return null;
  const [, amount, unit] =
    /^(\d+(?:\.\d+)?) (GB|TB)$/.exec(spec.values[0]!) ?? [];
  return amount ? Number(amount) * (unit === "TB" ? 1024 : 1) : null;
}

export function rowOf(
  { key, name, better }: Comparison["groups"][number]["attributes"][number],
  specs: (ProductSpec | null)[],
): CompareRow {
  const values = specs.map(
    (spec) =>
      spec && JSON.stringify(spec.type === "text" ? spec.values : spec.value),
  );
  const same = values.every((v) => v !== null && v === values[0]);
  const numbers = specs.flatMap((s) => amountOf(s) ?? []);
  const top = better === "lower" ? Math.min(...numbers) : Math.max(...numbers);
  const marked = better !== null && new Set(numbers).size > 1;
  return {
    key,
    name,
    specs,
    same,
    best: specs.map((spec) => marked && amountOf(spec) === top),
  };
}

export const LEADS = ["rating", "price", "sales", "specs"] as const;
export type Lead = (typeof LEADS)[number];

/** How many specs each wins, and what each leads in; a tie has no leader. */
export function verdictOf(products: ComparedProduct[], rows: CompareRow[]) {
  const wins = products.map((_, i) => rows.filter((r) => r.best[i]).length);
  /** `null` can't lead. */
  const leaderOf = (
    score: (p: ComparedProduct, i: number) => number | null,
  ) => {
    const scores = products.map((p, i) => score(p, i) ?? -Infinity);
    const top = Math.max(...scores);
    const [first, second] = scores.flatMap((s, i) => (s === top ? i : []));
    return top === -Infinity || second !== undefined ? undefined : first;
  };
  const leaders: Record<Lead, number | undefined> = {
    rating: leaderOf(({ rating }) => (rating.count > 0 ? rating.avg : null)),
    price: leaderOf((p) => (p.stock > 0 ? -p.price : null)),
    sales: leaderOf((p) => p.sales30d || null),
    specs: leaderOf((_, i) => wins[i] || null),
  };
  return products.map((_, i) => ({
    wins: wins[i]!,
    leads: LEADS.filter((lead) => leaders[lead] === i),
  }));
}
