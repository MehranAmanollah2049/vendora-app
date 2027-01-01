// Story videos (14B, PRD §7.3). The server names every file and records it
// for the store before a byte arrives. On Vercel the browser sends the video
// straight to Blob with a token for that one name (the server's own requests
// stop at 4.5 MB); the `local` driver takes one multipart request instead.
// shortcut: the server checks type and size only, not the video's length (checked in the browser); add an ffprobe check if anyone abuses it.
import { generateClientTokenFromReadWriteToken } from "@vercel/blob/client";
import type { RequestHandler } from "express";
import multer from "multer";
import { trusted, type Types } from "mongoose";

import { API_BASE_PATH } from "../../config/api.js";
import { getEnv } from "../../config/env.js";
import { jobs, onJob } from "../../lib/drivers/jobs.js";
import { storage, STORED_FILE_NAME } from "../../lib/drivers/storage.js";
import {
  AppError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import { Story, STORY_HOURS, StoryUpload } from "./story.model.js";

export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
const EXT = { "video/mp4": "mp4", "video/quicktime": "mov" } as const;

const UPLOAD_MS = STORY_HOURS * 60 * 60 * 1000;

/** Records an upload's name for the store, so only its stories use it, and
 * schedules its cleanup: a file nobody shares within 24 hours leaves storage. */
export async function recordStoryUpload(
  key: string,
  storeId: Types.ObjectId,
): Promise<void> {
  await StoryUpload.create({ key, storeId });
  await jobs()
    .publish("expire-upload", { key }, UPLOAD_MS / 1000 + 60)
    .catch((err: unknown) =>
      // The sweep removes it instead.
      logger.warn({ err, key }, "expire-upload not scheduled"),
    );
}

/** The `expire-upload` job: a story file no story uses goes from storage. A
 * shared file stays until its story goes (which deletes it). Running it again
 * changes nothing. */
export async function expireUpload(key: string): Promise<void> {
  if (!STORED_FILE_NAME.test(key)) return;
  const upload = await StoryUpload.findOne({ key }).lean();
  if (!upload) return;
  const url = `${API_BASE_PATH}/uploads/${key}`;
  if (await Story.exists({ $or: [{ media: url }, { mediaLow: url }] })) return;
  await StoryUpload.deleteOne({ _id: upload._id });
  await storage().delete(key);
}

/** The sweep's share: unshared uploads whose job was lost. */
export async function sweepUploads(now = Date.now()): Promise<number> {
  const old = await StoryUpload.find({
    createdAt: trusted({ $lt: new Date(now - UPLOAD_MS - 60_000) }),
  })
    .select("key")
    .limit(200)
    .lean();
  for (const { key } of old) {
    await expireUpload(key).catch((err: unknown) =>
      logger.error({ err, key }, "upload sweep step failed"),
    );
  }
  return old.length;
}

onJob("expire-upload", async ({ key }) => {
  if (typeof key === "string") await expireUpload(key);
});

/** `POST /uploads/videos/token`: a name for the video, and on Blob a token to
 * send it there. `clientToken: null`: send it to `POST /uploads/videos`. */
export async function videoToken(
  storeId: Types.ObjectId,
  contentType: keyof typeof EXT,
): Promise<{ url: string; pathname: string; clientToken: string | null }> {
  const pathname = `${crypto.randomUUID()}.${EXT[contentType]}`;
  await recordStoryUpload(pathname, storeId);
  const env = getEnv();
  const clientToken =
    env.STORAGE_DRIVER === "vercel-blob"
      ? await generateClientTokenFromReadWriteToken({
          token: env.BLOB_READ_WRITE_TOKEN!,
          pathname,
          allowedContentTypes: [contentType],
          maximumSizeInBytes: MAX_VIDEO_BYTES,
          validUntil: Date.now() + 60 * 60 * 1000,
          addRandomSuffix: false,
        })
      : null;
  return { url: `${API_BASE_PATH}/uploads/${pathname}`, pathname, clientToken };
}

/** An MP4 or QuickTime file: an `ftyp` box first, whatever the name says. */
const isVideo = (data: Buffer) =>
  data.subarray(4, 8).toString("latin1") === "ftyp";

const single = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_VIDEO_BYTES, files: 1, fields: 0, parts: 1 },
}).single("file");

/** Reads one video into `req.file` (the `local` driver only). */
export const videoUpload: RequestHandler = (req, res, next) => {
  if (getEnv().STORAGE_DRIVER === "vercel-blob") {
    throw new ConflictError("CONFLICT", "Send videos to Blob with a token");
  }
  single(req, res, (error: unknown) => {
    if (
      error instanceof multer.MulterError &&
      error.code === "LIMIT_FILE_SIZE"
    ) {
      next(
        new AppError(
          413,
          "PAYLOAD_TOO_LARGE",
          "The video is larger than 50 MB",
        ),
      );
      return;
    }
    if (error || !req.file) {
      next(new ValidationError({ file: "Send one video in the `file` field" }));
      return;
    }
    next();
  });
};

/** `POST /uploads/videos?key=`: stores the video under the name it was
 * given, once. */
export async function storeVideo(
  storeId: Types.ObjectId,
  key: string,
  data: Buffer,
): Promise<{ url: string }> {
  const upload = await StoryUpload.findOne({ key, storeId }).lean();
  if (!upload) throw new NotFoundError("Ask for a name first");
  if (!isVideo(data)) {
    throw new AppError(415, "UNSUPPORTED_MEDIA", "Use an MP4 or MOV video");
  }
  const type = key.endsWith(".mov") ? "video/quicktime" : "video/mp4";
  try {
    return { url: (await storage().put(key, data, type)).url };
  } catch {
    // `wx`: the name already has a file.
    throw new ConflictError("CONFLICT", "This video is already uploaded");
  }
}
