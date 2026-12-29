// Story videos (14B, PRD §7.3). The server names every file and records it
// for the store before a byte arrives. On Vercel the browser sends the video
// straight to Blob with a token for that one name (the server's own requests
// stop at 4.5 MB); the `local` driver takes one multipart request instead.
// shortcut: the server checks type and size only, not the video's length (checked in the browser); add an ffprobe check if anyone abuses it.
import { generateClientTokenFromReadWriteToken } from "@vercel/blob/client";
import type { RequestHandler } from "express";
import multer from "multer";
import type { Types } from "mongoose";

import { API_BASE_PATH } from "../../config/api.js";
import { getEnv } from "../../config/env.js";
import { storage } from "../../lib/drivers/storage.js";
import {
  AppError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from "../../lib/errors.js";
import { StoryUpload } from "./story.model.js";

export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
const EXT = { "video/mp4": "mp4", "video/quicktime": "mov" } as const;

/** Records an upload's name for the store, so only its stories use it. */
export async function recordStoryUpload(
  key: string,
  storeId: Types.ObjectId,
): Promise<void> {
  await StoryUpload.create({ key, storeId });
}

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
