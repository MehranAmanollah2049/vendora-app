import { trusted, type Types } from "mongoose";

import { localize, type L10n, type Locale } from "../../lib/locale.js";
import { Store } from "../stores/store.model.js";
import { Brand } from "./brand.model.js";
import { Category } from "./category.model.js";
import { nearestByHue } from "./color-hue.js";
import type { AttributeDef } from "./category.types.js";
import { availableOf, Offer } from "./offer.model.js";
import { cardOffers } from "./product-card.service.js";
import type { CardOffer, DealOffer } from "./product-card.types.js";
import type {
  PublicAttributeFacet,
  PublicFacets,
} from "./product-facets.types.js";
import {
  DISCOUNT_STEPS,
  RATING_STEPS,
  type ProductFilters,
} from "./product-list.schemas.js";
import { Product } from "./product.model.js";
import type { ProductFields } from "./product.types.js";
import { Variant } from "./variant.model.js";

type CategoryNode = {
  id: string;
  slug: string;
  name: L10n;
  icon?: string;
  parent: string | null;
  /** From the top down to itself. */
  lineage: string[];
  /** Its filters, the inherited ones first. */
  attributes: Map<string, AttributeDef>;
};

type RowOffer = {
  store: string;
  inStock: boolean;
  fast: boolean;
  warranty: boolean;
  attrs: Record<string, string>;
};

/** A product on offer, with all the filters look at. */
export type ProductRow = Pick<
  ProductFields,
  "_id" | "title" | "specs" | "variantAxes" | "stats" | "createdAt"
> & {
  brand: string;
  category: CategoryNode | undefined;
  /** What its card shows. */
  card: CardOffer & Partial<DealOffer>;
  offers: RowOffer[];
};

/** One filter. A product matches when a single offer passes all of them: the
 * black M that ships tomorrow has to be one and the same. */
type Filter = {
  key: string;
  test: (row: ProductRow, offer: RowOffer) => boolean;
};

const idsOf = (docs: { _id: Types.ObjectId }[]) => docs.map((d) => d._id);

async function loadCategories(): Promise<Map<string, CategoryNode>> {
  const found = await Category.find({ isActive: true })
    .select("name slug icon parentId ancestors attributes")
    .sort({ order: 1, _id: 1 })
    .lean();
  const byId = new Map(found.map((c) => [String(c._id), c]));
  return new Map(
    found.map((c) => {
      const lineage = [...c.ancestors, c._id].map(String);
      return [
        String(c._id),
        {
          id: String(c._id),
          slug: c.slug,
          name: c.name,
          icon: c.icon,
          parent: c.parentId && String(c.parentId),
          lineage,
          attributes: new Map(
            lineage
              .flatMap((id) => byId.get(id)?.attributes ?? [])
              .filter((a) => a.isFilterable && a.type !== "text")
              .map((a) => [a.key, a]),
          ),
        },
      ];
    }),
  );
}

/** Which offers count: those of the flash deals, or of one store. */
type Scope = { deals?: DealOffer[]; storeId?: Types.ObjectId };

/** shortcut: reads every product on offer for each answer, fine for a few
 * thousand behind the CDN; count in the database when the catalog grows. */
async function loadRows(
  match: Record<string, unknown>,
  categories: Map<string, CategoryNode>,
  { deals, storeId }: Scope,
): Promise<ProductRow[]> {
  const dealOf = new Map(deals?.map((d) => [String(d.productId), d]));
  // An aggregation: `match` holds operators the server wrote itself.
  const products = await Product.aggregate<ProductFields>([
    {
      $match: {
        ...match,
        ...(deals && { _id: { $in: deals.map((d) => d.productId) } }),
        status: "approved",
      },
    },
    {
      $project: {
        title: 1,
        categoryId: 1,
        brandId: 1,
        specs: 1,
        variantAxes: 1,
        colors: 1,
        stats: 1,
        createdAt: 1,
      },
    },
  ]);
  const ofThese = { productId: trusted({ $in: idsOf(products) }) };
  const [offers, variants, cards] = await Promise.all([
    Offer.find({
      ...ofThese,
      ...(storeId && { storeId }),
      ...(deals && {
        _id: trusted({ $in: deals.flatMap((d) => d.offerIds) }),
      }),
      status: "active",
    })
      .select(
        "productId storeId variantId stock reserved shipsInDays warranty.months",
      )
      .lean(),
    Variant.find(ofThese).select("attrs").lean(),
    deals
      ? products.map((p) => dealOf.get(String(p._id))!)
      : cardOffers(idsOf(products), storeId),
  ]);
  const attrsOf = new Map(variants.map((v) => [String(v._id), v.attrs]));
  const offersOf = Map.groupBy(offers, (o) => String(o.productId));
  return products.flatMap((p, i) => {
    const own = offersOf.get(String(p._id));
    if (!own) return [];
    const category = categories.get(String(p.categoryId));
    const palette = category?.attributes.get("color")?.options ?? [];
    /** A seller color counts as the category color nearest it (PRD §4.2). */
    const filtered = (attrs: Record<string, string>) => {
      const added =
        attrs.color && p.colors.find((c) => c.value === attrs.color);
      if (!added || palette.some((o) => o.value === added.value)) return attrs;
      const near = nearestByHue(added.hex, palette);
      return near ? { ...attrs, color: near.value } : attrs;
    };
    return {
      ...p,
      brand: String(p.brandId),
      category,
      card: cards[i]!,
      offers: own.map((o) => ({
        store: String(o.storeId),
        inStock: availableOf(o) > 0,
        fast: availableOf(o) > 0 && o.shipsInDays <= 1,
        warranty: o.warranty.months > 0,
        attrs: filtered(attrsOf.get(String(o.variantId)) ?? {}),
      })),
    };
  });
}

/** The values of an attribute: the variant's, if in stock, or the product's. */
function valuesOf(key: string, row: ProductRow, offer: RowOffer): unknown[] {
  if (!row.variantAxes.includes(key)) return [row.specs[key] ?? []].flat();
  return offer.inStock ? [offer.attrs[key]] : [];
}

const inRange = (value: unknown, min?: number, max?: number) =>
  typeof value === "number" &&
  value >= (min ?? -Infinity) &&
  value <= (max ?? Infinity);

/** What the query asks of an attribute; `undefined` when nothing it knows. */
function attributeTest(
  def: AttributeDef,
  asked: ProductFilters["attrs"],
): ((value: unknown) => boolean) | undefined {
  if (def.type === "number") {
    const [min, max] = ["min", "max"].map((end) => {
      const n = Number(asked[`${def.key}_${end}`] ?? NaN);
      return Number.isNaN(n) ? undefined : n;
    });
    if (min === undefined && max === undefined) return undefined;
    return (value) => inRange(value, min, max);
  }
  const wanted = asked[def.key]?.split(",") ?? [];
  if (def.type === "boolean") {
    return wanted.includes("1") ? (value) => value === true : undefined;
  }
  const known = new Set<unknown>(
    def.options?.map((o) => o.value).filter((v) => wanted.includes(v)),
  );
  return known.size > 0 ? (value) => known.has(value) : undefined;
}

/** A product whose category doesn't have the attribute passes: it can only
 * be counted for a choice that would drop this filter. */
const attributeFilter = (
  { key }: AttributeDef,
  asked: ProductFilters["attrs"],
): Filter => ({
  key: `attr.${key}`,
  test: (row, offer) => {
    const def = row.category?.attributes.get(key);
    const test = def && attributeTest(def, asked);
    return !test || valuesOf(key, row, offer).some(test);
  },
});

/** The deepest category all the rows are in. */
function sharedCategory(
  rows: ProductRow[],
  categories: Map<string, CategoryNode>,
): CategoryNode | undefined {
  const [first, ...rest] = new Set(rows.map((r) => r.category));
  const id = first?.lineage.findLast((id) =>
    rest.every((c) => c?.lineage.includes(id)),
  );
  return id ? categories.get(id) : undefined;
}

/** The category's order, with Color third (PRD §4.17). */
function filtersOf(category: CategoryNode | undefined): AttributeDef[] {
  const all = [...(category?.attributes.values() ?? [])];
  const rest = all.filter((a) => a.key !== "color");
  return [
    ...rest.slice(0, 2),
    ...all.filter((a) => a.key === "color"),
    ...rest.slice(2),
  ];
}

/**
 * The products a query asks for (PRD §4.17), and the facets to narrow them
 * further. Both come from the same rows and the same tests, so a count is
 * always what its choice shows.
 */
export async function filterProducts(
  match: Record<string, unknown>,
  query: ProductFilters,
  locale: Locale,
  only: Scope = {},
): Promise<{ rows: ProductRow[]; facets: () => PublicFacets }> {
  const [categories, brands, stores] = await Promise.all([
    loadCategories(),
    Brand.find({ isActive: true }).select("name slug").lean(),
    Store.find().select("name slug isPlatform").lean(),
  ]);
  const all = await loadRows(match, categories, only);
  const nodes = [...categories.values()];
  const selected = nodes.find((c) => c.slug === query.category);

  const idsBySlug = (
    docs: { _id: Types.ObjectId; slug: string }[],
    slugs: string[],
  ) =>
    new Set(
      docs.filter((d) => slugs.includes(d.slug)).map((d) => String(d._id)),
    );
  const chosenBrands = idsBySlug(brands, query.brand ?? []);
  const chosenStores = idsBySlug(stores, query.seller ?? []);

  const filters: Filter[] = [];
  const add = (on: unknown, key: string, test: Filter["test"]) => {
    if (on !== undefined) filters.push({ key, test });
  };
  add(
    query.category,
    "category",
    (row) => !!selected && !!row.category?.lineage.includes(selected.id),
  );
  add(query.brand, "brand", (row) => chosenBrands.has(row.brand));
  add(query.seller, "seller", (_, offer) => chosenStores.has(offer.store));
  // Sold-out cards show no price, so no range holds them.
  add(
    query.price_min ?? query.price_max,
    "price",
    ({ card }) =>
      card.stock > 0 && inRange(card.price, query.price_min, query.price_max),
  );
  add(query.rating, "rating", (r) => r.stats.ratingAvg >= query.rating!);
  add(
    query.discount_min,
    "discount",
    (row) => row.card.discountPct >= query.discount_min!,
  );
  add(query.in_stock, "in_stock", (_, offer) => offer.inStock);
  add(query.ships_within, "ships_within", (_, offer) => offer.fast);
  add(query.warranty, "warranty", (_, offer) => offer.warranty);

  const passing = (row: ProductRow, tests: Filter[]) =>
    row.offers.filter((offer) => tests.every((f) => f.test(row, offer)));
  const matching = (tests: Filter[]) =>
    all.filter((row) => passing(row, tests).length > 0);

  /** The category and the words alone: what there is to choose from. */
  const scope = matching(filters.filter((f) => f.key === "category"));
  // With no result left, the filters on screen stay as they are.
  const shared =
    sharedCategory(matching(filters), categories) ??
    sharedCategory(scope, categories) ??
    selected;
  const attributes = filtersOf(shared);
  const asked = (defs: AttributeDef[]) =>
    defs
      .filter((def) => attributeTest(def, query.attrs))
      .map((def) => attributeFilter(def, query.attrs));
  const plain = filters.filter((f) => f.key !== "category");
  filters.push(...asked(attributes));

  const facets = (): PublicFacets => {
    /** Products per value, under every filter but `key`'s own. */
    const tally = (
      key: string,
      values: (row: ProductRow, offer: RowOffer) => unknown[],
      rows = all,
      tests = filters.filter((f) => f.key !== key),
    ) => {
      const counts = new Map<unknown, number>();
      for (const row of rows) {
        const own = passing(row, tests).flatMap((offer) => values(row, offer));
        for (const value of new Set(own)) {
          counts.set(value, (counts.get(value) ?? 0) + 1);
        }
      }
      return (value: unknown) => counts.get(value) ?? 0;
    };
    const steps = (key: string, all: readonly number[], of: typeof stepOf) => {
      const count = tally(key, (row) => all.filter((n) => of(row) >= n));
      return Object.fromEntries(all.map((n) => [n, count(n)]));
    };
    const stepOf = (row: ProductRow) => row.card.discountPct;

    /** Bounds under the other filters, or of all there is to choose from. */
    const bounds = (key: string, value: (row: ProductRow) => unknown) => {
      const numbers = (rows: ProductRow[]) =>
        rows.map(value).filter((n) => typeof n === "number");
      const left = numbers(matching(filters.filter((f) => f.key !== key)));
      const found = left.length > 0 ? left : numbers(scope);
      return found.length > 0
        ? { min: Math.min(...found), max: Math.max(...found) }
        : null;
    };

    /** Ordered by what the scope holds, so a filter never reorders them.
     * Chosen ones stay, also where there is nothing of them. */
    const listed = <T extends { _id: Types.ObjectId; slug: string }>(
      docs: T[],
      key: string,
      value: (row: ProductRow, offer: RowOffer) => string,
      chosen: Set<string>,
    ) => {
      const inScope = tally(key, (r, o) => [value(r, o)], scope, []);
      const count = tally(key, (r, o) => [value(r, o)]);
      return docs
        .map((doc) => ({ doc, id: String(doc._id) }))
        .filter(({ id }) => inScope(id) > 0 || chosen.has(id))
        .sort(
          (a, b) =>
            inScope(b.id) - inScope(a.id) ||
            a.doc.slug.localeCompare(b.doc.slug),
        )
        .map(({ doc, id }) => ({ doc, count: count(id) }));
    };

    const lineage = (row: ProductRow) => row.category?.lineage ?? [];
    const anywhere = matching(plain);
    /** As its own list: another category may drop an attribute filter. */
    const inCategory = (id: string) => {
      const rows = anywhere.filter((row) => lineage(row).includes(id));
      const own = asked(filtersOf(sharedCategory(rows, categories)));
      return rows.filter((row) => passing(row, [...plain, ...own]).length > 0)
        .length;
    };
    const anyIn = tally("category", lineage, all, []);
    const childrenOf = (id: string | null) =>
      nodes.filter((c) => c.parent === id && anyIn(c.id) > 0);
    const isLeaf = selected && childrenOf(selected.id).length === 0;
    const level = isLeaf ? selected.parent : (selected?.id ?? null);

    const attributeFacet = (def: AttributeDef): PublicAttributeFacet[] => {
      const { key, type, options } = def;
      const base = { key, name: localize(def.name, locale) };
      const values = (r: ProductRow, o: RowOffer) => valuesOf(key, r, o);
      if (type === "number") {
        const range = bounds(`attr.${key}`, (row) => row.specs[key]);
        return range
          ? [{ ...base, type, unit: def.unit ?? null, ...range }]
          : [];
      }
      const count = tally(`attr.${key}`, values);
      if (type === "boolean") return [{ ...base, type, count: count(true) }];
      if (type === "text") return [];
      return [
        {
          ...base,
          type,
          options: (options ?? []).map((o) => ({
            value: o.value,
            label: localize(o.label, locale),
            hex: o.hex ?? null,
            count: count(o.value),
          })),
        },
      ];
    };

    const flag = (key: string, on: (offer: RowOffer) => boolean) =>
      tally(key, (_, offer) => [on(offer)])(true);

    return {
      category: {
        path: (level ? categories.get(level)!.lineage : []).flatMap((id) => {
          const c = categories.get(id);
          return c
            ? [
                {
                  slug: c.slug,
                  name: localize(c.name, locale),
                  count: inCategory(id),
                },
              ]
            : [];
        }),
        options: nodes
          .filter(
            (c) => c.parent === level && (anyIn(c.id) > 0 || c === selected),
          )
          .map((c) => ({
            slug: c.slug,
            name: localize(c.name, locale),
            icon: c.icon ?? null,
            count: inCategory(c.id),
            hasChildren: childrenOf(c.id).length > 0,
          })),
      },
      brands: listed(brands, "brand", (row) => row.brand, chosenBrands).map(
        ({ doc, count }) => ({
          slug: doc.slug,
          name: localize(doc.name, locale),
          count,
        }),
      ),
      price: bounds("price", ({ card }) =>
        card.stock > 0 ? card.price : undefined,
      ),
      attributes: attributes.flatMap(attributeFacet),
      rating: steps("rating", RATING_STEPS, (row) => row.stats.ratingAvg),
      discount: steps("discount", DISCOUNT_STEPS, stepOf),
      sellers: listed(stores, "seller", (_, offer) => offer.store, chosenStores)
        .sort((a, b) => Number(b.doc.isPlatform) - Number(a.doc.isPlatform))
        .map(({ doc, count }) => ({
          slug: doc.slug,
          name: doc.name,
          isPlatform: doc.isPlatform,
          count,
        })),
      inStock: flag("in_stock", (offer) => offer.inStock),
      shipsWithin: flag("ships_within", (offer) => offer.fast),
      warranty: flag("warranty", (offer) => offer.warranty),
    };
  };

  return { rows: matching(filters), facets };
}
