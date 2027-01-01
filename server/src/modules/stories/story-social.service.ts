// Likes, comments and viewers (14C, PRD §4.26).
import { trusted, Types, type ClientSession } from "mongoose";

import { inTransaction } from "../../lib/after-commit.js";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "../../lib/errors.js";
import { Store } from "../stores/store.model.js";
import { User } from "../users/user.model.js";
import { Story } from "./story.model.js";
import { openStory } from "./story.service.js";
import {
  StoryComment,
  StoryCommentLike,
  StoryLike,
  StoryView,
} from "./story-social.model.js";
import type { PublicStoryComment, StoryViewer } from "./story.types.js";
import { storyChanged } from "./story-live.js";

const UNDO_MS = 10 * 60 * 1000;
const PAGE = 20;

type Caller = {
  _id: Types.ObjectId;
  role: string;
  storeId?: Types.ObjectId | null;
};

/** Likes or unlikes; doing it again changes nothing. */
export async function setStoryLike(
  userId: Types.ObjectId,
  id: string,
  liked: boolean,
): Promise<{ liked: boolean }> {
  const story = await openStory(id);
  await inTransaction(async (session) => {
    const like = { storyId: story._id, userId };
    const changed = liked
      ? (
          await StoryLike.updateOne(
            like,
            { $setOnInsert: like },
            { upsert: true, session },
          )
        ).upsertedCount
      : -(await StoryLike.deleteOne(like, { session })).deletedCount;
    if (changed) {
      await Story.updateOne(
        { _id: story._id },
        { $inc: { likeCount: changed } },
        { session },
      );
    }
  });
  storyChanged(story._id);
  return { liked };
}

async function toPublicComments(
  comments: {
    _id: Types.ObjectId;
    userId: Types.ObjectId;
    parentId?: Types.ObjectId | null;
    body: string;
    createdAt: Date;
    editedAt?: Date | null;
    likeCount?: number;
  }[],
  storeId: Types.ObjectId,
): Promise<PublicStoryComment[]> {
  const [users, store] = await Promise.all([
    User.find({ _id: trusted({ $in: comments.map((c) => c.userId) }) })
      .select("name avatarUrl role storeId")
      .lean(),
    Store.findById(storeId).select("name logo isPlatform").lean(),
  ]);
  return comments.map((c) => {
    const user = users.find((u) => u._id.equals(c.userId));
    const seller =
      !!user &&
      (!!user.storeId?.equals(storeId) ||
        (user.role === "admin" && !!store?.isPlatform));
    return {
      id: c._id.toHexString(),
      parentId: c.parentId ? c.parentId.toHexString() : null,
      body: c.body,
      createdAt: c.createdAt.toISOString(),
      author: {
        id: c.userId.toHexString(),
        name: seller ? store!.name : (user?.name ?? ""),
        avatarUrl: seller ? (store!.logo ?? null) : (user?.avatarUrl ?? null),
        seller,
        isPlatform: seller && !!store?.isPlatform,
      },
      replies: [],
      likeCount: c.likeCount ?? 0,
      edited: !!c.editedAt,
    };
  });
}

/** `GET /stories/:id/comments?cursor`: top-level comments oldest first, 20
 * at a time, each with its replies; the cursor is the last comment of the
 * page before. */
export async function listComments(
  id: string,
  cursor?: string,
): Promise<{ items: PublicStoryComment[]; nextCursor: string | null }> {
  const story = await openStory(id);
  const after = cursor && (await StoryComment.findById(cursor).lean());
  const found = await StoryComment.find({
    storyId: story._id,
    parentId: null,
    deletedAt: null,
    ...(after && {
      $or: [
        { createdAt: trusted({ $lt: after.createdAt }) },
        { createdAt: after.createdAt, _id: trusted({ $lt: after._id }) },
      ],
    }),
  })
    // Newest first, so a new one shows on top (owner, 2026-12-30); replies
    // stay oldest first under their comment.
    .sort({ createdAt: -1, _id: -1 })
    .limit(PAGE + 1)
    .lean();
  const page = found.slice(0, PAGE);
  // shortcut: every reply comes with its comment; page them if threads grow
  // past a few hundred.
  const replies = await StoryComment.find({
    parentId: trusted({ $in: page.map((c) => c._id) }),
    deletedAt: null,
  })
    .sort({ createdAt: 1, _id: 1 })
    .limit(500)
    .lean();
  const all = await toPublicComments([...page, ...replies], story.storeId);
  const items = all.slice(0, page.length).map((c) => ({
    ...c,
    replies: all.slice(page.length).filter((r) => r.parentId === c.id),
  }));
  return {
    items,
    nextCursor: found.length > PAGE ? items.at(-1)!.id : null,
  };
}

/** A comment, or a reply: a reply to a reply joins the same thread. */
export async function postComment(
  userId: Types.ObjectId,
  id: string,
  body: string,
  parentId?: string,
): Promise<PublicStoryComment> {
  const story = await openStory(id);
  const parent = parentId
    ? await StoryComment.findOne({
        _id: parentId,
        storyId: story._id,
        deletedAt: null,
      }).lean()
    : null;
  if (parentId && !parent) throw new NotFoundError("Comment not found");
  const comment = await inTransaction(async (session) => {
    const [made] = await StoryComment.create(
      [
        {
          storyId: story._id,
          userId,
          body: body.trim(),
          parentId: parent ? (parent.parentId ?? parent._id) : null,
        },
      ],
      { session },
    );
    await Story.updateOne(
      { _id: story._id },
      { $inc: { commentCount: 1 } },
      { session },
    );
    return made!;
  });
  storyChanged(story._id);
  return (await toPublicComments([comment], story.storeId))[0]!;
}

/** A comment its author or an admin may delete or bring back (owner,
 * 2026-12-30): no one else, not even the store's seller. */
async function ownComment(caller: Caller, id: string) {
  const comment = Types.ObjectId.isValid(id)
    ? await StoryComment.findById(id).lean()
    : null;
  if (!comment) throw new NotFoundError("Comment not found");
  if (caller.role !== "admin" && !comment.userId.equals(caller._id)) {
    throw new ForbiddenError();
  }
  return comment;
}

const liveReplies = (id: Types.ObjectId, session: ClientSession) =>
  StoryComment.countDocuments({ parentId: id, deletedAt: null }).session(
    session,
  );

/** `DELETE /stories/comments/:id`: its author or an admin; a soft delete, so Undo can
 * bring it back. */
export async function deleteComment(caller: Caller, id: string): Promise<void> {
  const comment = await ownComment(caller, id);
  if (comment.deletedAt) return;
  await inTransaction(async (session) => {
    const { modifiedCount } = await StoryComment.updateOne(
      { _id: comment._id, deletedAt: null },
      { deletedAt: new Date() },
      { session },
    );
    if (modifiedCount) {
      // A thread's replies leave with it.
      const replies = await liveReplies(comment._id, session);
      await Story.updateOne(
        { _id: comment.storyId },
        { $inc: { commentCount: -1 - replies } },
        { session },
      );
    }
  });
  storyChanged(comment.storyId);
}

/** `PATCH /stories/comments/:id`: its author changes the text (no one else,
 * not even the seller or an admin). */
export async function editComment(
  caller: Caller,
  id: string,
  body: string,
): Promise<PublicStoryComment> {
  const comment = Types.ObjectId.isValid(id)
    ? await StoryComment.findOne({ _id: id, deletedAt: null }).lean()
    : null;
  const story = comment && (await Story.findById(comment.storyId).lean());
  if (!comment || !story) throw new NotFoundError("Comment not found");
  if (!comment.userId.equals(caller._id)) throw new ForbiddenError();
  const updated = await StoryComment.findOneAndUpdate(
    { _id: comment._id },
    { body: body.trim(), editedAt: new Date() },
    { new: true },
  ).lean();
  storyChanged(story._id);
  return (await toPublicComments([updated!], story.storeId))[0]!;
}

/** `POST /stories/comments/:id/like { liked }`: anyone, guests too; one like
 * per voter (`user:<id>` or `device:<id>`), so repeating it changes nothing.
 * Returns the new count. */
export async function likeComment(
  voter: string,
  id: string,
  liked: boolean,
): Promise<number> {
  const comment = Types.ObjectId.isValid(id)
    ? await StoryComment.findOne({ _id: id, deletedAt: null }).lean()
    : null;
  if (!comment) throw new NotFoundError("Comment not found");
  await openStory(comment.storyId.toHexString());
  await inTransaction(async (session) => {
    let change: number;
    if (liked) {
      // An upsert, not a create: a duplicate key would abort the transaction.
      const { upsertedCount } = await StoryCommentLike.updateOne(
        { commentId: comment._id, voter },
        { $setOnInsert: { storyId: comment.storyId } },
        { upsert: true, session },
      );
      change = upsertedCount;
    } else {
      const { deletedCount } = await StoryCommentLike.deleteOne(
        { commentId: comment._id, voter },
        { session },
      );
      change = -deletedCount;
    }
    if (change) {
      await StoryComment.updateOne(
        { _id: comment._id },
        { $inc: { likeCount: change } },
        { session },
      );
    }
  });
  storyChanged(comment.storyId);
  const fresh = await StoryComment.findById(comment._id)
    .select("likeCount")
    .lean();
  return fresh?.likeCount ?? 0;
}

/** `POST /stories/comments/:id/restore`: Undo, within 10 minutes. */
export async function restoreComment(
  caller: Caller,
  id: string,
): Promise<void> {
  const comment = await ownComment(caller, id);
  if (!comment.deletedAt) return;
  if (Date.now() - comment.deletedAt.getTime() > UNDO_MS) {
    throw new ConflictError("CONFLICT", "It's too late to undo this");
  }
  await inTransaction(async (session) => {
    const { modifiedCount } = await StoryComment.updateOne(
      { _id: comment._id, deletedAt: comment.deletedAt },
      { deletedAt: null },
      { session },
    );
    if (modifiedCount) {
      const replies = await liveReplies(comment._id, session);
      await Story.updateOne(
        { _id: comment.storyId },
        { $inc: { commentCount: 1 + replies } },
        { session },
      );
    }
  });
  storyChanged(comment.storyId);
}

/** `GET /seller/stories/:id/viewers?cursor`: who watched, newest first, and
 * whether they liked it. */
export async function listViewers(
  storeId: Types.ObjectId,
  id: string,
  cursor?: string,
): Promise<{ items: StoryViewer[]; nextCursor: string | null }> {
  const story = Types.ObjectId.isValid(id)
    ? await Story.findOne({ _id: id, storeId }).lean()
    : null;
  if (!story) throw new NotFoundError("Story not found");
  // The store's own people never show, views kept from before they were
  // skipped included: its sellers, and admins on Vendora's (D26).
  const platform = await Store.exists({ _id: storeId, isPlatform: true });
  const own = await User.find({
    $or: [{ storeId }, ...(platform ? [{ role: "admin" as const }] : [])],
  }).distinct("_id");
  const before = cursor && (await StoryView.findById(cursor).lean());
  const views = await StoryView.find({
    storyId: story._id,
    userId: trusted({ $nin: own }),
    ...(before && {
      $or: [
        { at: trusted({ $lt: before.at }) },
        { at: before.at, _id: trusted({ $lt: before._id }) },
      ],
    }),
  })
    .sort({ at: -1, _id: -1 })
    .limit(PAGE + 1)
    .lean();
  const page = views.slice(0, PAGE);
  const ids = page.map((v) => v.userId);
  const [users, likes] = await Promise.all([
    User.find({ _id: trusted({ $in: ids }) })
      .select("name avatarUrl")
      .lean(),
    StoryLike.find({ storyId: story._id, userId: trusted({ $in: ids }) })
      .select("userId")
      .lean(),
  ]);
  return {
    items: page.map((v) => {
      const user = users.find((u) => u._id.equals(v.userId));
      return {
        name: user?.name ?? "",
        avatarUrl: user?.avatarUrl ?? null,
        liked: likes.some((l) => l.userId.equals(v.userId)),
        at: v.at.toISOString(),
      };
    }),
    nextCursor: views.length > PAGE ? page.at(-1)!._id.toHexString() : null,
  };
}
