// Home content (PRD §12.8, 10N): the home hero slides and the search box
// promo. The storefront reads the active ones in order (`activeBanners`).
import { trusted } from "mongoose";

import { NotFoundError } from "../../lib/errors.js";
import { Banner, type BannerFields } from "../home/banner.model.js";
import type { BannerInput, BannerPatch } from "./admin.schemas.js";
import type { AdminBanner } from "./admin.types.js";

const toBanner = (b: BannerFields): AdminBanner => ({
  id: b._id.toHexString(),
  placement: b.placement,
  image: b.image,
  link: b.link,
  title: b.title ?? null,
  order: b.order,
  isActive: b.isActive,
});

/** Every banner, in order, with the full translations. */
export async function listBanners(): Promise<AdminBanner[]> {
  const rows = await Banner.find().sort({ order: 1, _id: 1 }).lean();
  return rows.map(toBanner);
}

/** A new banner goes last in its placement. */
export async function createBanner(input: BannerInput): Promise<AdminBanner> {
  const last = await Banner.findOne({ placement: input.placement })
    .sort({ order: -1 })
    .select("order")
    .lean();
  const banner = await Banner.create({
    placement: input.placement,
    image: input.image,
    link: input.link,
    title: input.title ?? undefined,
    isActive: input.isActive ?? true,
    order: (last?.order ?? -1) + 1,
  });
  return toBanner(banner.toObject());
}

export async function updateBanner(
  id: string,
  { placement, image, link, title, isActive }: BannerPatch,
): Promise<void> {
  const { matchedCount } = await Banner.updateOne(
    { _id: id },
    {
      $set: {
        ...(placement && { placement }),
        ...(image && { image }),
        ...(link && { link }),
        ...(title && { title }),
        ...(isActive !== undefined && { isActive }),
      },
      ...(title === null && { $unset: { title: 1 } }),
    },
  );
  if (!matchedCount) throw new NotFoundError("Banner not found");
}

export async function deleteBanner(id: string): Promise<void> {
  const { deletedCount } = await Banner.deleteOne({ _id: id });
  if (!deletedCount) throw new NotFoundError("Banner not found");
}

/** The ids of one placement in their new order; other ids are ignored. */
export async function reorderBanners(ids: string[]): Promise<void> {
  const known = await Banner.find({ _id: trusted({ $in: ids }) })
    .select("_id")
    .lean();
  const exists = new Set(known.map((b) => String(b._id)));
  const moves = ids
    .filter((id) => exists.has(id))
    .map((id, order) => ({
      updateOne: { filter: { _id: id }, update: { $set: { order } } },
    }));
  if (moves.length) await Banner.bulkWrite(moves);
}
