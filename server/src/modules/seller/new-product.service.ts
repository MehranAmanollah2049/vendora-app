// A seller creating a product the catalog doesn't have (PRD §4.1 step 2):
// the form a category asks for, the duplicate check, and the submission
// that waits for an admin with its variants and the store's offers.
import { trusted, type ClientSession, type Types } from "mongoose";

import { afterCommit, inTransaction } from "../../lib/after-commit.js";
import { aiEnabled } from "../../lib/drivers/ai.js";
import { reasonOf } from "../../lib/drivers/gemini.js";
import { translator } from "../../lib/drivers/translate.js";
import {
  AppError,
  ConflictError,
  isDuplicateKeyError,
  NotFoundError,
  ValidationError,
} from "../../lib/errors.js";
import {
  localize,
  localizeDigits,
  type L10n,
  type Locale,
} from "../../lib/locale.js";
import { logger } from "../../lib/logger.js";
import { normalizeSearch, searchTextOf } from "../../lib/search.js";
import { scheduleAuto } from "../autoprocess/auto-schedule.js";
import { approveOwn } from "../autoprocess/autoprocess.service.js";
import { Brand } from "../catalog/brand.model.js";
import { Category } from "../catalog/category.model.js";
import type { AttributeDef } from "../catalog/category.types.js";
import { Offer } from "../catalog/offer.model.js";
import { recordPrices } from "../catalog/price-history.service.js";
import { refreshOfferStats } from "../catalog/product-stats.service.js";
import { withInherited } from "../catalog/product-detail.service.js";
import { Product } from "../catalog/product.model.js";
import type { ProductColor } from "../catalog/product.types.js";
import { Variant } from "../catalog/variant.model.js";
import { slugify } from "../requests/request.service.js";
import { headsOf } from "./sell.service.js";
import type { NewProductInput } from "./seller.schemas.js";
import type { CategoryForm, ProductHead } from "./seller.types.js";

const COLOR = "color";
const DAY = 86_400_000;
/** Possible duplicates shown at most. */
const DUPLICATES = 5;

/** An active leaf with its inherited attributes, else `404`. */
export async function leafOf(slug: string) {
  const category = await Category.findOne({ slug, isActive: true })
    .select("name slug ancestors attributes")
    .lean();
  if (!category || (await Category.exists({ parentId: category._id }))) {
    throw new NotFoundError("Category not found");
  }
  const { path, defs } = await withInherited(category);
  return { category, path, defs: [...defs.values()] };
}

const optionsOf = (def: AttributeDef, locale: Locale) =>
  (def.options ?? []).map((o) => ({
    value: o.value,
    label: localizeDigits(localize(o.label, locale), locale),
    hex: o.hex ?? null,
  }));

/**
 * What the wizard asks for a leaf category (PRD §12.7): its path, the specs
 * (non-variant attributes) and the variant axes with their options, and the
 * brands to pick from.
 */
export async function categoryForm(
  slug: string,
  locale: Locale,
): Promise<CategoryForm> {
  const { path, defs } = await leafOf(slug);
  // shortcut: every active brand, A–Z; filter by `categoryIds` once the
  // brand list grows past a dropdown.
  const brands = await Brand.find({ isActive: true })
    .select("name slug")
    .lean();
  const name = (l: L10n) => localize(l, locale);
  return {
    slug,
    path: path.map((c) => name(c.name)),
    specs: defs
      .filter((d) => !d.isVariant)
      .map((d) => ({
        key: d.key,
        name: name(d.name),
        type: d.type === "color" ? "select" : d.type,
        unit: d.unit ?? null,
        min: d.min ?? null,
        max: d.max ?? null,
        options: optionsOf(d, locale),
        required: d.isRequired,
      })),
    axes: defs
      .filter((d) => d.isVariant)
      .map((d) => ({
        key: d.key,
        name: name(d.name),
        type: d.key === COLOR ? "color" : "select",
        options: optionsOf(d, locale),
      })),
    brands: brands
      .map((b) => ({ slug: b.slug, name: name(b.name) }))
      .sort((a, b) => a.name.localeCompare(b.name, locale)),
  };
}

/** The range message of PRD §4.1.1: "Enter a number from 6 to 100 mm." */
const rangeText = (def: AttributeDef) =>
  `Enter a number from ${def.min ?? "any"} to ${def.max ?? "any"}${def.unit ? ` ${def.unit}` : ""}`;

/** Checks every spec against its attribute (PRD §4.1.1); field errors are
 * keyed `specs.<key>`. */
export function checkSpecs(
  specs: NewProductInput["specs"],
  defs: AttributeDef[],
) {
  const errors: Record<string, string> = {};
  const own = defs.filter((d) => !d.isVariant);
  for (const [key, value] of Object.entries(specs)) {
    const def = own.find((d) => d.key === key);
    const field = `specs.${key}`;
    const allowed = new Set((def?.options ?? []).map((o) => o.value));
    if (!def) errors[field] = "Not a spec of this category";
    else if (def.type === "number") {
      if (
        typeof value !== "number" ||
        (def.min !== undefined && value < def.min) ||
        (def.max !== undefined && value > def.max)
      ) {
        errors[field] = rangeText(def);
      }
    } else if (def.type === "boolean") {
      if (typeof value !== "boolean") errors[field] = "Choose yes or no";
    } else if (def.type === "text") {
      if (typeof value !== "string") errors[field] = "Enter a text";
    } else if (def.type === "multiselect") {
      if (
        !Array.isArray(value) ||
        new Set(value).size !== value.length ||
        !value.every((v) => allowed.has(v))
      ) {
        errors[field] = "Not an option";
      }
    } else if (typeof value !== "string" || !allowed.has(value)) {
      errors[field] = "Not an option";
    }
  }
  for (const def of own) {
    if (def.isRequired && specs[def.key] === undefined) {
      errors[`specs.${def.key}`] = "Required";
    }
  }
  return errors;
}

const sameName = (a: string, b: string) =>
  a.localeCompare(b, "en", { sensitivity: "accent" }) === 0;

/**
 * The variants as stored: every axis of the category takes one option per
 * variant (PRD §4.1.1), and on the color axis a new seller color by its
 * name. Answers the attrs, the colors to add and the field errors.
 */
function checkVariants(
  input: NewProductInput,
  axes: AttributeDef[],
  storeId: Types.ObjectId,
) {
  const errors: Record<string, string> = {};
  const colorAxis = axes.find((a) => a.key === COLOR);
  const colors: ProductColor[] = [];
  input.colors.forEach(({ name, hex }, i) => {
    const label = name.trim().replace(/\s+/g, " ");
    const value = slugify(label);
    const taken = [
      ...(colorAxis?.options ?? []).map((o) => ({
        value: o.value,
        name: o.label.en,
      })),
      ...colors.map((c) => ({ value: c.value, name: c.label.en })),
    ].find((o) => o.value === value || sameName(o.name, label));
    if (!colorAxis) errors[`colors.${i}`] = "This category has no colors";
    else if (taken) errors[`colors.${i}.name`] = `${taken.name} is taken`;
    // Reviewed with the product (PRD §4.1 step 3), not on its own.
    colors.push({
      value,
      label: { en: label },
      hex: hex.toUpperCase(),
      status: "approved",
      storeId,
    });
  });

  const keys = axes
    .map((a) => a.key)
    .sort()
    .join();
  const seen = new Set<string>();
  const variants = input.variants.map((variant, i) => {
    const attrs = { ...variant.attrs };
    if (Object.keys(attrs).sort().join() !== keys) {
      errors[`variants.${i}.attrs`] = axes.length
        ? `Choose one of each: ${axes.map((a) => a.key).join(", ")}`
        : "This category has no variants";
      return attrs;
    }
    for (const axis of axes) {
      const value = attrs[axis.key]!;
      const added =
        axis.key === COLOR &&
        input.colors.findIndex((c) => sameName(c.name.trim(), value.trim()));
      if (typeof added === "number" && added >= 0) {
        attrs[axis.key] = colors[added]!.value;
      } else if (!(axis.options ?? []).some((o) => o.value === value)) {
        errors[`variants.${i}.attrs.${axis.key}`] = "Not an option";
      }
    }
    const combo = JSON.stringify(axes.map((a) => attrs[a.key]));
    if (seen.has(combo)) errors[`variants.${i}`] = "This variant is twice";
    seen.add(combo);
    return attrs;
  });
  const used = new Set(variants.map((v) => v[COLOR]));

  // The gallery, then each color's own photo (PRD §4.1.1); a variant shows
  // its color's.
  const images = [...input.images];
  const photoOf = new Map<string, number>();
  input.variants.forEach(({ attrs }, i) => {
    const named = attrs[COLOR];
    if (!colorAxis || named === undefined) return;
    const url = input.colorImages[named];
    if (!url) {
      errors[`colorImages.${named}`] = "Add a photo of this color";
      return;
    }
    if (!images.includes(url)) images.push(url);
    photoOf.set(variants[i]![COLOR]!, images.indexOf(url));
  });
  const photos = new Set(Object.values(input.colorImages));
  if (input.images.filter((u) => !photos.has(u)).length > 10) {
    errors.images = "Use up to 10 photos";
  }
  return {
    variants: variants.map((attrs) => ({
      attrs,
      image: photoOf.get(attrs[COLOR]!),
    })),
    images,
    colors: colors.filter((c) => used.has(c.value)),
    errors,
  };
}

const sameSpec = (a: unknown, b: unknown) =>
  JSON.stringify(Array.isArray(a) ? [...(a as string[])].sort() : a) ===
  JSON.stringify(Array.isArray(b) ? [...(b as string[])].sort() : b);

/**
 * Approved products of the same leaf that may be this one (PRD §4.1): the
 * same brand, and a similar title (two shared words besides the brand's, or
 * all of a shorter title's) or every identity attribute equal. Identity
 * attributes alone are too broad (screen size, headphone type). `match` is
 * how alike they are, in percent: the shared title words of the longer
 * title, or 100 with every identity attribute equal.
 * shortcut: scans the leaf's approved products; use a text index when a
 * leaf holds thousands.
 */
export async function findDuplicates(
  input: Pick<NewProductInput, "title" | "specs"> & { except?: Types.ObjectId },
  categoryId: Types.ObjectId,
  brand: { _id: Types.ObjectId; name: L10n },
  defs: AttributeDef[],
  locale: Locale,
): Promise<(ProductHead & { match: number })[]> {
  const candidates = await Product.find({
    categoryId,
    status: "approved",
    ...(input.except && { _id: trusted({ $ne: input.except }) }),
  })
    .select("slug title images brandId categoryId stats specs")
    .lean();
  const brandWords = new Set(
    normalizeSearch(Object.values(brand.name).join(" ")).split(" "),
  );
  const wordsOf = (text: string) =>
    new Set(
      normalizeSearch(text)
        .split(" ")
        .filter((w) => w && !brandWords.has(w)),
    );
  const mine = wordsOf(input.title.en);
  const identity = defs.filter((d) => d.isIdentity && !d.isVariant);
  /** The share of the longer title's words both have, 0 below the bar. */
  const sharedWith = (title: string) => {
    const theirs = wordsOf(title);
    const shared = [...mine].filter((w) => theirs.has(w)).length;
    return shared > 0 && shared >= Math.min(2, mine.size, theirs.size)
      ? Math.round((shared / Math.max(mine.size, theirs.size)) * 100)
      : 0;
  };
  const sameIdentity = (p: (typeof candidates)[number]) =>
    identity.length > 0 &&
    identity.every(
      (d) =>
        input.specs[d.key] !== undefined &&
        sameSpec(input.specs[d.key], p.specs[d.key]),
    );
  // The closest first.
  const matches = candidates
    .filter((p) => brand._id.equals(p.brandId ?? undefined))
    .map((p) => ({
      p,
      match: sameIdentity(p) ? 100 : sharedWith(p.title.en),
    }))
    .filter(({ match }) => match > 0)
    .sort((a, b) => b.match - a.match)
    .slice(0, DUPLICATES);
  const head = await headsOf(
    matches.map(({ p }) => p),
    locale,
  );
  return matches.map(({ p, match }) => ({ ...head(p), match }));
}

/** The title's slug, with `-2`, `-3`… when a product has it. */
async function uniqueProductSlug(title: string): Promise<string> {
  const base =
    slugify(title)
      .slice(0, 80)
      .replace(/-+$/, "")
      .replace(/^store$/, "") || "product";
  for (let n = 1; ; n++) {
    const slug = n === 1 ? base : `${base}-${n}`;
    if (!(await Product.exists({ slug }))) return slug;
  }
}

/** Translations left empty are dropped, so English fills in (PRD §4.20). */
const cleanL10n = (text: NewProductInput["title"]): L10n =>
  Object.fromEntries(
    Object.entries(text).filter(([, v]) => typeof v === "string" && v),
  ) as L10n;

/**
 * Checks a submission (PRD §4.1.1) and finds its possible duplicates: the
 * leaf, the brand, the specs and the variants, as `422` field errors.
 */
async function checkSubmission(
  storeId: Types.ObjectId,
  input: NewProductInput,
  locale: Locale,
) {
  const { category, path, defs } = await leafOf(input.category).catch(() => {
    throw new ValidationError({ category: "Pick a category from the list" });
  });
  const brand = await Brand.findOne({ slug: input.brand, isActive: true })
    .select("name")
    .lean();
  const axes = defs.filter((d) => d.isVariant);
  const checked = checkVariants(input, axes, storeId);
  const now = Date.now();
  const errors = {
    ...(brand ? {} : { brand: "Pick a brand from the list" }),
    ...checkSpecs(input.specs, defs),
    ...checked.errors,
    ...Object.fromEntries(
      input.variants.flatMap((v, i) =>
        v.saleEndsAt && v.saleEndsAt.getTime() <= now
          ? [[`variants.${i}.saleEndsAt`, "Pick a day after today"]]
          : [],
      ),
    ),
  };
  if (!brand || Object.keys(errors).length) throw new ValidationError(errors);
  const possibleDuplicates = await findDuplicates(
    input,
    category._id,
    brand,
    defs,
    locale,
  );
  const title = cleanL10n(input.title);
  return {
    possibleDuplicates,
    variants: checked.variants,
    /** The product's fields a submission sets. */
    fields: {
      title,
      categoryId: category._id,
      brandId: brand._id,
      description: cleanL10n(input.description),
      images: checked.images.map((url) => ({ url })),
      specs: input.specs,
      variantAxes: axes.map((a) => a.key),
      colors: checked.colors,
      status: "pending" as const,
      searchText: searchTextOf(
        [title, brand.name, ...path.map((c) => c.name)].flatMap((text) =>
          Object.values(text),
        ),
      ),
    },
  };
}

/** Duplicates and no `different: true` → `409 POSSIBLE_DUPLICATE`. */
function refuseDuplicates(
  input: NewProductInput,
  possibleDuplicates: ProductHead[],
) {
  if (possibleDuplicates.length && !input.different) {
    throw new ConflictError(
      "POSSIBLE_DUPLICATE",
      "This product may be in the catalog already",
      { possibleDuplicates },
    );
  }
}

/** The submission's variants and the store's offer on each, `pending` until
 * an admin approves the product (10C), or `active` on an admin's own. */
async function insertVariants(
  session: ClientSession,
  productId: Types.ObjectId,
  storeId: Types.ObjectId,
  input: NewProductInput,
  variantsIn: { attrs: Record<string, string>; image?: number }[],
  status: "pending" | "active" = "pending",
) {
  const now = new Date();
  const sku = (n: number) =>
    `VD-${productId.toHexString().slice(-6).toUpperCase()}-${String(n + 1).padStart(2, "0")}`;
  const variants = await Variant.insertMany(
    variantsIn.map((v, n) => ({ productId, ...v, sku: sku(n) })),
    { session },
  );
  await Offer.insertMany(
    input.variants.map((v, i) => ({
      storeId,
      productId,
      variantId: variants[i]!._id,
      price: v.price,
      ...(v.salePrice !== undefined && {
        salePrice: v.salePrice,
        saleStartsAt: now,
        saleEndsAt: v.saleEndsAt ?? new Date(now.getTime() + 7 * DAY),
        saleSold: 0,
      }),
      stock: v.stock,
      warranty: { months: v.warrantyMonths },
      shipsInDays: v.shipsInDays,
      ...(v.note && { note: { en: v.note } }),
      status,
    })),
    { session },
  );
}

/**
 * Submits a new product (PRD §4.1): it waits as `pending` for an admin with
 * its variants and the store's offer on each, which stay `pending` until the
 * product is approved. `dryRun` only checks the input and answers the
 * possible duplicates; a real submission with duplicates needs `different`.
 * An admin's product (`byAdmin`, PRD §4.1) is `approved` at once, with
 * Vendora's offers (`storeId`) live and `createdBy.storeId` null.
 */
export async function createProduct(
  user: { _id: Types.ObjectId; role: string },
  storeId: Types.ObjectId,
  input: NewProductInput,
  dryRun: boolean,
  locale: Locale,
  byAdmin = false,
): Promise<{
  product: { id: string; slug: string; status: "pending" | "approved" } | null;
  possibleDuplicates: ProductHead[];
}> {
  const { possibleDuplicates, variants, fields } = await checkSubmission(
    storeId,
    input,
    locale,
  );
  if (dryRun) return { product: null, possibleDuplicates };
  refuseDuplicates(input, possibleDuplicates);

  const slug = await uniqueProductSlug(input.title.en);
  const status = byAdmin ? ("approved" as const) : ("pending" as const);
  // An admin's own store's submission goes through once saved (`approveOwn`).
  const ownByAdmin = !byAdmin && user.role === "admin";
  const saved = await inTransaction(async (session) => {
    let id: Types.ObjectId;
    try {
      id = (
        await Product.create(
          [
            {
              ...fields,
              status,
              slug,
              createdBy: {
                userId: user._id,
                storeId: byAdmin ? null : storeId,
              },
            },
          ],
          { session },
        )
      )[0]!._id;
    } catch (error) {
      // Two submissions with one title at once.
      if (isDuplicateKeyError(error)) {
        throw new ConflictError("CONFLICT", "Try sending it again");
      }
      throw error;
    }
    await insertVariants(
      session,
      id,
      storeId,
      input,
      variants,
      byAdmin ? "active" : "pending",
    );
    if (byAdmin) {
      await refreshOfferStats(id, session);
      afterCommit(session, "price history", () => recordPrices(id));
    } else if (!ownByAdmin) {
      afterCommit(session, "auto-process", () => scheduleAuto("product", id));
    }
    return { id, product: { id: id.toHexString(), slug, status } };
  });
  const product = ownByAdmin
    ? {
        ...saved.product,
        status: await approveOwn("product", saved.id, user._id),
      }
    : saved.product;
  return { product, possibleDuplicates };
}

/**
 * "Edit and send again" (PRD §12.7): the store's own submission, while
 * `pending` or `rejected`, takes the wizard's whole input again and waits
 * for an admin as `pending`; its variants and offers are replaced (nobody
 * else sells a product that isn't approved). The slug stays.
 */
export async function resubmitProduct(
  user: { _id: Types.ObjectId; role: string },
  storeId: Types.ObjectId,
  id: string,
  input: NewProductInput,
  locale: Locale,
): Promise<{ id: string; slug: string; status: "pending" | "approved" }> {
  const own = { _id: id, "createdBy.storeId": storeId };
  const current = await Product.findOne(own).select("slug status").lean();
  if (!current) throw new NotFoundError("Product not found");
  const editable = trusted({ $in: ["pending", "rejected"] as const });
  const refuse = () =>
    new ConflictError(
      "INVALID_TRANSITION",
      "This product was reviewed already",
    );
  if (current.status !== "pending" && current.status !== "rejected") {
    throw refuse();
  }
  const { possibleDuplicates, variants, fields } = await checkSubmission(
    storeId,
    input,
    locale,
  );
  refuseDuplicates(input, possibleDuplicates);
  const admin = user.role === "admin";
  const saved = await inTransaction(async (session) => {
    const updated = await Product.updateOne(
      { ...own, status: editable },
      { $set: fields, $unset: { rejectReason: 1 } },
      { session },
    );
    // An admin approved it meanwhile.
    if (!updated.matchedCount) throw refuse();
    await Offer.deleteMany({ productId: current._id }, { session });
    await Variant.deleteMany({ productId: current._id }, { session });
    await insertVariants(session, current._id, storeId, input, variants);
    if (!admin) {
      afterCommit(session, "auto-process", () =>
        scheduleAuto("product", current._id),
      );
    }
    return { id, slug: current.slug, status: "pending" as const };
  });
  if (!admin) return saved;
  return {
    ...saved,
    status: await approveOwn("product", current._id, user._id),
  };
}

/**
 * "Translate all" (PRD §4.20): the English fields into fa, ar and ckb in one
 * AI call. No AI, or it failed → `503 TRANSLATION_UNAVAILABLE`, and the form
 * stays editable by hand.
 */
export async function translateFields(
  fields: Record<string, string>,
): Promise<Record<"fa" | "ar" | "ckb", Record<string, string>>> {
  const unavailable = () =>
    new AppError(
      503,
      "TRANSLATION_UNAVAILABLE",
      "Translation is busy, try later",
    );
  if (!aiEnabled()) throw unavailable();
  const keys = Object.keys(fields);
  try {
    const { texts } = await translator().translateAll(
      keys.map((k) => fields[k]!),
    );
    const of = (l: "fa" | "ar" | "ckb") =>
      Object.fromEntries(keys.map((k, i) => [k, texts[l][i]!]));
    return { fa: of("fa"), ar: of("ar"), ckb: of("ckb") };
  } catch (error) {
    logger.warn({ reason: reasonOf(error) }, "translate all failed");
    throw unavailable();
  }
}
