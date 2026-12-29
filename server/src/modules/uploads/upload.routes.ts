import path from "node:path";

import { Router } from "express";

import { getEnv } from "../../config/env.js";
import { blobUrl, STORED_FILE_NAME } from "../../lib/drivers/storage.js";
import { AppError } from "../../lib/errors.js";

const notFound = () => new AppError(404, "NOT_FOUND", "File not found");

const CONTENT_TYPES: Record<string, string> = {
  ".webp": "image/webp",
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
};

const FOREVER = "public, max-age=31536000, immutable";

/** Uploaded files (both storage drivers). Public like any image host: names are
 * random UUIDs, and a file never changes under its name, so browsers may
 * keep it for good. */
export const uploadRoutes = Router();

uploadRoutes.get("/uploads/:file", (req, res, next) => {
  const { file } = req.params;
  // Only names the server itself writes: no dots, slashes or other formats.
  if (!STORED_FILE_NAME.test(file)) throw notFound();
  const env = getEnv();
  if (env.STORAGE_DRIVER === "vercel-blob") {
    res.set("Cache-Control", FOREVER);
    res.redirect(301, blobUrl(env.BLOB_READ_WRITE_TOKEN!, file));
    return;
  }
  res.sendFile(
    file,
    {
      root: path.resolve(env.UPLOAD_DIR),
      headers: {
        "Content-Type": CONTENT_TYPES[path.extname(file)]!,
        "Cache-Control": FOREVER,
      },
    },
    (error?: Error & { status?: number }) => {
      if (error) next(error.status === 404 ? notFound() : error);
    },
  );
});
