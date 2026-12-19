import path from "node:path";

import { Router } from "express";

import { getEnv } from "../../config/env.js";
import { LOCAL_FILE_NAME } from "../../lib/drivers/storage.js";
import { AppError } from "../../lib/errors.js";

const notFound = () => new AppError(404, "NOT_FOUND", "File not found");

/** The local storage driver's files. Public like any image host: names are
 * random UUIDs, and a file never changes under its name, so browsers may
 * keep it for good. */
export const uploadRoutes = Router();

uploadRoutes.get("/uploads/:file", (req, res, next) => {
  const { file } = req.params;
  // Only names the server itself writes: no dots, slashes or other formats.
  if (!LOCAL_FILE_NAME.test(file)) throw notFound();
  res.sendFile(
    file,
    {
      root: path.resolve(getEnv().UPLOAD_DIR),
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    },
    (error?: Error & { status?: number }) => {
      if (error) next(error.status === 404 ? notFound() : error);
    },
  );
});
