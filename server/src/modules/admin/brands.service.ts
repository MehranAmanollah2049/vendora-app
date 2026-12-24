// Catalog → Brands (PRD §3.4, §12.8): the brands sellers pick for their
// products, and the up to 16 featured on the home page, in the admins' order.
import { trusted, Types, type ClientSession } from "mongoose";

import { inTransaction } from "../../lib/after-commit.js";
import {
  ConflictError,
  isDuplicateKeyError,
  NotFoundError,
  ValidationError,
} from "../../lib/errors.js";
import { localize, type Locale } from "../../lib/locale.js";
import { Brand } from "../catalog/brand.model.js";
import { Category } from "../catalog/category.model.js";
import { Product } from "../catalog/product.model.js";
import { slugify } from "../requests/request.service.js";
import type { BrandInput, BrandPatch } from "./admin.schemas.js";
import type { AdminBrand } from "./admin.types.js";

export const ADMIN_BRANDS_PER_PAGE = 20;
export const MAX_FEATURED = 16;
const escapeRegex = (q: string) => q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Brands whose name (in any language) has `q`, the featured first in their
 * order, then A to Z.
 * shortcut: sorts every match in memory (a few hundred brands at most); page
 * in the database once the catalog has thousands.
 */
export async function listAdminBrands(
  { q, page }: { q?: string; page: number },
  locale: Locale,
): Promise<{ data: AdminBrand[]; total: number }> {
  const match = q ? new RegExp(escapeRegex(q), "i") : undefined;
  const all = await Brand.find(
    match
      ? {
          $or: (["en", "fa", "ar", "ckb"] as const).map((l) => ({
            [`name.${l}`]: match,
          })),
        }
      : {},
  ).lean();
  all.sort(
    (a, b) =>
      (a.featuredOrder ?? Infinity) - (b.featuredOrder ?? Infinity) ||
      a.name.en.localeCompare(b.name.en),
  );
  const rows = all.slice(
    (page - 1) * ADMIN_BRANDS_PER_PAGE,
    page * ADMIN_BRANDS_PER_PAGE,
  );
  const counts = await Product.aggregate<{
    _id: Types.ObjectId;
    n: number;
    categories: Types.ObjectId[];
  }>([
    { $match: { brandId: { $in: rows.map((b) => b._id) } } },
    {
      $group: {
        _id: "$brandId",
        n: { $sum: 1 },
        categories: { $addToSet: "$categoryId" },
      },
    },
  ]);
  const categories = await Category.find({
    _id: trusted({ $in: counts.flatMap((c) => c.categories) }),
  })
    .select("name")
    .lean();
  const categoryOf = new Map(categories.map((c) => [String(c._id), c]));
  const countOf = new Map(counts.map((c) => [String(c._id), c]));
  return {
    total: all.length,
    data: rows.map((b) => ({
      id: b._id.toHexString(),
      slug: b.slug,
      name: b.name,
      logo: b.logo ?? null,
      description: b.description ?? null,
      categories: (countOf.get(String(b._id))?.categories ?? []).flatMap(
        (id) => {
          const c = categoryOf.get(String(id));
          return c ? { id: String(id), name: localize(c.name, locale) } : [];
        },
      ),
      isActive: b.isActive,
      featuredOrder: b.featuredOrder ?? null,
      productCount: countOf.get(String(b._id))?.n ?? 0,
    })),
  };
}

const slugTaken = () =>
  new ValidationError({ slug: "Another brand has this link" });

export async function createBrand(input: BrandInput): Promise<{ id: string }> {
  try {
    const brand = await Brand.create({
      name: input.name,
      slug: input.slug ?? slugify(input.name.en),
      logo: input.logo ?? undefined,
      description: input.description ?? undefined,
      isActive: input.isActive ?? true,
    });
    return { id: brand._id.toHexString() };
  } catch (error) {
    if (isDuplicateKeyError(error)) throw slugTaken();
    throw error;
  }
}

/** Puts the brand at `position` (1-based, clamped to the end) of the
 * featured row, or takes it out with `null`; the rest close up. */
async function setFeatured(
  id: Types.ObjectId,
  position: number | null,
  session: ClientSession,
) {
  const row = (
    await Brand.find({ featuredOrder: trusted({ $gt: 0 }) })
      .sort({ featuredOrder: 1, _id: 1 })
      .select("_id")
      .session(session)
      .lean()
  )
    .map((b) => b._id)
    .filter((b) => !b.equals(id));
  if (position !== null) {
    if (row.length >= MAX_FEATURED) {
      throw new ConflictError(
        "FEATURED_FULL",
        `${MAX_FEATURED} brands are featured already`,
      );
    }
    row.splice(Math.min(position, row.length + 1) - 1, 0, id);
  }
  await Brand.bulkWrite(
    [
      ...row.map((b, i) => ({
        updateOne: {
          filter: { _id: b },
          update: { $set: { featuredOrder: i + 1 } },
        },
      })),
      ...(position === null
        ? [
            {
              updateOne: {
                filter: { _id: id },
                update: { $unset: { featuredOrder: 1 } },
              },
            },
          ]
        : []),
    ],
    { session },
  );
}

export async function updateBrand(
  id: string,
  patch: BrandPatch,
): Promise<void> {
  const _id = new Types.ObjectId(id);
  if (!(await Brand.exists({ _id })))
    throw new NotFoundError("Brand not found");
  const $set: Record<string, unknown> = {};
  const $unset: Record<string, 1> = {};
  for (const key of [
    "name",
    "slug",
    "logo",
    "description",
    "isActive",
  ] as const) {
    if (patch[key] === undefined) continue;
    if (patch[key] === null) $unset[key] = 1;
    else $set[key] = patch[key];
  }
  try {
    await inTransaction(async (session) => {
      await Brand.updateOne({ _id }, { $set, $unset }, { session });
      if (patch.featuredOrder !== undefined) {
        await setFeatured(_id, patch.featuredOrder, session);
      }
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) throw slugTaken();
    throw error;
  }
}

/** Only a brand no product uses. */
export async function deleteBrand(id: string): Promise<void> {
  const _id = new Types.ObjectId(id);
  if (!(await Brand.exists({ _id })))
    throw new NotFoundError("Brand not found");
  if (await Product.exists({ brandId: _id })) {
    throw new ConflictError("CONFLICT", "Products use this brand");
  }
  await inTransaction(async (session) => {
    await setFeatured(_id, null, session);
    await Brand.deleteOne({ _id }, { session });
  });
}
