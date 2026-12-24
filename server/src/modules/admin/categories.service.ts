// Catalog → Categories (PRD §3.3, §12.8): the tree sellers pick from and the
// attribute builder. Only admins change it; a category products sit in keeps
// what those products rely on.
import { trusted, Types } from "mongoose";

import {
  ConflictError,
  isDuplicateKeyError,
  NotFoundError,
  ValidationError,
} from "../../lib/errors.js";
import { Category } from "../catalog/category.model.js";
import type {
  AttributeDef,
  CategoryFields,
} from "../catalog/category.types.js";
import { Product } from "../catalog/product.model.js";
import { slugify } from "../requests/request.service.js";
import type {
  AttributeInput,
  CategoryInput,
  CategoryPatch,
} from "./admin.schemas.js";

/** Mobile → Phones → Android phones (PRD §3.3). */
const MAX_DEPTH = 3;

export type AdminCategory = Omit<
  CategoryFields,
  "_id" | "parentId" | "ancestors" | "createdAt" | "updatedAt"
> & {
  id: string;
  parentId: string | null;
  /** Products in it and below, in any status. */
  productCount: number;
};

/** Every category, siblings in their order; the client builds the tree. */
export async function listAdminCategories(): Promise<AdminCategory[]> {
  const [categories, counts] = await Promise.all([
    Category.find().sort({ order: 1, _id: 1 }).lean(),
    Product.aggregate<{ _id: Types.ObjectId; n: number }>([
      { $group: { _id: "$categoryId", n: { $sum: 1 } } },
    ]),
  ]);
  const own = new Map(counts.map((c) => [String(c._id), c.n]));
  const below = new Map<string, number>();
  for (const c of categories) {
    const n = own.get(String(c._id)) ?? 0;
    for (const id of [c._id, ...c.ancestors]) {
      below.set(String(id), (below.get(String(id)) ?? 0) + n);
    }
  }
  return categories.map((c) => ({
    id: c._id.toHexString(),
    name: c.name,
    shortName: c.shortName,
    slug: c.slug,
    parentId: c.parentId?.toHexString() ?? null,
    icon: c.icon,
    image: c.image,
    attributes: c.attributes,
    order: c.order,
    isActive: c.isActive,
    productCount: below.get(String(c._id)) ?? 0,
  }));
}

const categoryOf = async (id: string | Types.ObjectId) => {
  const c = await Category.findById(id).lean();
  if (!c) throw new NotFoundError("Category not found");
  return c;
};

/** The category and every one below it. */
async function subtree(id: Types.ObjectId): Promise<Types.ObjectId[]> {
  return [id, ...(await Category.distinct("_id", { ancestors: id }))];
}
/** Has products in it or anywhere below. */
async function hasProducts(id: Types.ObjectId): Promise<boolean> {
  const ids = await subtree(id);
  return !!(await Product.exists({ categoryId: trusted({ $in: ids }) }));
}

const slugTaken = () =>
  new ValidationError({ slug: "Another category has this link" });

/** Adds a category at the end of its siblings; a parent must have room for
 * a level more and no products of its own (they sit only in leaves). */
export async function createCategory(
  input: CategoryInput,
): Promise<{ id: string }> {
  const parent = input.parentId ? await categoryOf(input.parentId) : null;
  if (parent && parent.ancestors.length + 1 >= MAX_DEPTH) {
    throw new ValidationError({ parentId: "The tree has 3 levels at most" });
  }
  if (parent && (await Product.exists({ categoryId: parent._id }))) {
    throw new ConflictError(
      "CONFLICT",
      "Products sit in this category, so it can't have categories below it",
    );
  }
  const last = await Category.findOne({ parentId: parent?._id ?? null })
    .sort({ order: -1 })
    .select("order")
    .lean();
  try {
    const [c] = await Category.create([
      {
        name: input.name,
        shortName: input.shortName ?? undefined,
        slug: input.slug ?? slugify(input.name.en),
        parentId: parent?._id ?? null,
        ancestors: parent ? [...parent.ancestors, parent._id] : [],
        icon: input.icon ?? undefined,
        image: input.image ?? undefined,
        isActive: input.isActive ?? true,
        order: (last?.order ?? -1) + 1,
      },
    ]);
    return { id: c!._id.toHexString() };
  } catch (error) {
    if (isDuplicateKeyError(error)) throw slugTaken();
    throw error;
  }
}

/**
 * Changes a category and its own attributes (the whole list). Keys stay
 * unique over what it inherits and what lies below it. With products in it
 * or below, an attribute, its type, its variant flag and its options can't
 * be taken away: the products' specs and variants use them.
 */
export async function updateCategory(
  id: string,
  patch: CategoryPatch,
): Promise<void> {
  const c = await categoryOf(id);
  const $set: Record<string, unknown> = {};
  const $unset: Record<string, 1> = {};
  for (const key of [
    "name",
    "shortName",
    "slug",
    "icon",
    "image",
    "isActive",
  ] as const) {
    if (patch[key] === undefined) continue;
    if (patch[key] === null) $unset[key] = 1;
    else $set[key] = patch[key];
  }
  if (patch.attributes) {
    await checkAttributes(c, patch.attributes);
    $set.attributes = patch.attributes;
  }
  try {
    await Category.updateOne({ _id: c._id }, { $set, $unset });
  } catch (error) {
    if (isDuplicateKeyError(error)) throw slugTaken();
    throw error;
  }
}

async function checkAttributes(
  c: CategoryFields,
  next: AttributeInput[],
): Promise<void> {
  const keys = next.map((a) => a.key);
  if (new Set(keys).size !== keys.length) {
    throw new ValidationError({ attributes: "Each key once" });
  }
  const [above, below] = await Promise.all([
    Category.find({ _id: trusted({ $in: c.ancestors }) })
      .select("attributes.key")
      .lean(),
    Category.find({ ancestors: c._id }).select("attributes.key").lean(),
  ]);
  const others = new Set(
    [...above, ...below].flatMap((x) => x.attributes.map((a) => a.key)),
  );
  const clash = keys.find((k) => others.has(k));
  if (clash) {
    throw new ValidationError({
      attributes: `"${clash}" is already used above or below this category`,
    });
  }
  if (!(await hasProducts(c._id))) return;
  for (const old of c.attributes) {
    const now = next.find((a) => a.key === old.key);
    const lost = !now
      ? "it can't be removed"
      : now.type !== old.type
        ? "its type can't change"
        : now.isVariant !== old.isVariant
          ? "its variant flag can't change"
          : missingOption(old, now);
    if (lost) {
      throw new ConflictError(
        "CONFLICT",
        `Products use "${old.name.en}": ${lost}`,
        { key: old.key },
      );
    }
  }
}

const missingOption = (old: AttributeDef, now: AttributeInput) => {
  const gone = (old.options ?? []).find(
    (o) => !now.options?.some((n) => n.value === o.value),
  );
  return gone ? `the option "${gone.label.en}" can't be removed` : null;
};

/** Deletes a category with nothing below it and no products. */
export async function deleteCategory(id: string): Promise<void> {
  const c = await categoryOf(id);
  if (await Category.exists({ parentId: c._id })) {
    throw new ConflictError("CONFLICT", "Delete the categories below it first");
  }
  if (await Product.exists({ categoryId: c._id })) {
    throw new ConflictError("CONFLICT", "Products sit in this category");
  }
  await Category.deleteOne({ _id: c._id });
}

/** Puts siblings in the given order (drag to reorder). */
export async function reorderCategories(ids: string[]): Promise<void> {
  const found = await Category.find({ _id: trusted({ $in: ids }) })
    .select("parentId")
    .lean();
  const parent = found[0]?.parentId?.toHexString() ?? null;
  const siblings = await Category.countDocuments({
    parentId: parent ? new Types.ObjectId(parent) : null,
  });
  if (
    found.length !== new Set(ids).size ||
    found.length !== ids.length ||
    found.some((c) => (c.parentId?.toHexString() ?? null) !== parent) ||
    siblings !== ids.length
  ) {
    throw new ValidationError({ ids: "Send every sibling once" });
  }
  await Category.bulkWrite(
    ids.map((id, order) => ({
      updateOne: {
        filter: { _id: new Types.ObjectId(id) },
        update: { $set: { order } },
      },
    })),
  );
}
