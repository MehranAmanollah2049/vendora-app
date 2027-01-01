// Highlights (14D, PRD §4.26): named rows of stories on the store page that
// outlive the 24 hours.
import { trusted, Types } from "mongoose";

import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "../../lib/errors.js";
import type { Locale } from "../../lib/locale.js";
import { activeStore } from "../stores/store-page.service.js";
import { Story } from "./story.model.js";
import { expireReleased, toPublicStories } from "./story.service.js";
import {
  Highlight,
  MAX_HIGHLIGHTS,
  MAX_HIGHLIGHT_STORIES,
  type HighlightFields,
} from "./story-social.model.js";
import type { PublicHighlight, PublicStory } from "./story.types.js";
import { storiesChanged } from "./story-live.js";

async function toPublic(
  highlights: HighlightFields[],
  locale: Locale,
): Promise<PublicHighlight[]> {
  const stories = await Story.find({
    _id: trusted({ $in: highlights.flatMap((h) => h.storyIds) }),
  }).lean();
  const shown = new Map(
    (await toPublicStories(stories, locale)).map((s) => [s.id, s]),
  );
  return highlights
    .map((h) => ({
      id: h._id.toHexString(),
      title: h.title,
      stories: h.storyIds.flatMap((id) => shown.get(String(id)) ?? []),
      coverId:
        h.coverId && shown.has(String(h.coverId)) ? String(h.coverId) : null,
      coverImage: h.coverImage ?? null,
    }))
    .filter((h) => h.stories.length);
}

/** `GET /stores/:slug/highlights`: in the order they were made; empty ones
 * are left out. */
export async function storeHighlights(
  slug: string,
  locale: Locale,
): Promise<PublicHighlight[]> {
  const store = await activeStore(slug);
  const highlights = await Highlight.find({ storeId: store._id })
    .sort({ createdAt: 1, _id: 1 })
    .lean();
  return toPublic(highlights, locale);
}

/** The seller's own, empty ones too (the Add to highlight sheet), each with
 * the cover its store page circle shows. */
export async function ownHighlights(
  storeId: Types.ObjectId,
  locale: Locale,
): Promise<
  (Pick<PublicHighlight, "id" | "title" | "coverId" | "coverImage"> & {
    storyIds: string[];
    cover: PublicStory | null;
  })[]
> {
  const highlights = await Highlight.find({ storeId })
    .sort({ createdAt: 1, _id: 1 })
    .lean();
  const shown = new Map(
    (await toPublic(highlights, locale)).map((h) => [h.id, h]),
  );
  return highlights.map((h) => {
    const page = shown.get(h._id.toHexString());
    return {
      id: h._id.toHexString(),
      title: h.title,
      storyIds: h.storyIds.map(String),
      coverId: page?.coverId ?? null,
      coverImage: h.coverImage ?? null,
      cover: page
        ? (page.stories.find((s) => s.id === page.coverId) ?? page.stories[0]!)
        : null,
    };
  });
}

async function storeStoryIds(storeId: Types.ObjectId, ids: string[]) {
  const unique = [...new Set(ids)];
  const found = await Story.countDocuments({
    _id: trusted({ $in: unique.map((id) => new Types.ObjectId(id)) }),
    storeId,
  });
  if (found !== unique.length) {
    throw new ValidationError({ storyIds: "Pick your own stories" });
  }
  return unique.map((id) => new Types.ObjectId(id));
}

export async function createHighlight(
  storeId: Types.ObjectId,
  input: { title: string; storyIds?: string[] },
): Promise<{ id: string; title: string; storyIds: string[] }> {
  if ((await Highlight.countDocuments({ storeId })) >= MAX_HIGHLIGHTS) {
    throw new ConflictError(
      "CONFLICT",
      `A store can have ${MAX_HIGHLIGHTS} highlights`,
    );
  }
  const storyIds = await storeStoryIds(storeId, input.storyIds ?? []);
  const h = await Highlight.create({
    storeId,
    title: input.title.trim(),
    storyIds,
  });
  storiesChanged(storeId);
  return { id: h.id, title: h.title, storyIds: storyIds.map(String) };
}

/** Renames, reorders, adds or removes. Stories it lets go of that are past
 * their 24 hours leave now, unless another highlight keeps them. */
export async function updateHighlight(
  storeId: Types.ObjectId,
  id: string,
  patch: {
    title?: string;
    storyIds?: string[];
    coverId?: string | null;
    coverImage?: string | null;
  },
): Promise<{ id: string; title: string; storyIds: string[] }> {
  const h = Types.ObjectId.isValid(id)
    ? await Highlight.findOne({ _id: id, storeId })
    : null;
  if (!h) throw new NotFoundError("Highlight not found");
  const before = h.storyIds;
  if (patch.title !== undefined) h.title = patch.title.trim();
  if (patch.storyIds) {
    if (patch.storyIds.length > MAX_HIGHLIGHT_STORIES) {
      throw new ValidationError({ storyIds: "Too many stories" });
    }
    h.storyIds = await storeStoryIds(storeId, patch.storyIds);
  }
  if (patch.coverId !== undefined) {
    if (patch.coverId && !h.storyIds.some((s) => s.equals(patch.coverId))) {
      throw new ValidationError({ coverId: "Pick one of its stories" });
    }
    h.coverId = patch.coverId ? new Types.ObjectId(patch.coverId) : null;
    // A story picked as the cover replaces an image.
    if (patch.coverImage === undefined) h.coverImage = null;
  }
  if (patch.coverImage !== undefined) h.coverImage = patch.coverImage;
  await h.save();
  storiesChanged(storeId);
  expireReleased(before.filter((s) => !h.storyIds.some((k) => k.equals(s))));
  return { id, title: h.title, storyIds: h.storyIds.map(String) };
}

export async function deleteHighlight(
  storeId: Types.ObjectId,
  id: string,
): Promise<void> {
  const h = Types.ObjectId.isValid(id)
    ? await Highlight.findOneAndDelete({ _id: id, storeId }).lean()
    : null;
  if (!h) throw new NotFoundError("Highlight not found");
  storiesChanged(storeId);
  expireReleased(h.storyIds);
}
