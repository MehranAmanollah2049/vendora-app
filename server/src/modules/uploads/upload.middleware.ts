import type { RequestHandler } from "express";
import multer from "multer";

import { AppError, ValidationError } from "../../lib/errors.js";
import { MAX_IMAGE_BYTES } from "./image.js";

// In memory: the file is checked and re-encoded before anything is stored,
// and the 5 MB limit keeps memory bounded (PRD §6). One part, one file, no
// other fields.
const single = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES, files: 1, fields: 0, parts: 1 },
}).single("file");

const ONE_FILE = "Send one image in the `file` field";

function toAppError(error: unknown): AppError {
  if (error instanceof multer.MulterError) {
    if (error.code === "LIMIT_FILE_SIZE") {
      return new AppError(
        413,
        "PAYLOAD_TOO_LARGE",
        "The image is larger than 5 MB",
      );
    }
    return new ValidationError({ file: ONE_FILE });
  }
  // A malformed multipart body.
  return new AppError(400, "BAD_REQUEST", "Bad request");
}

/** Reads one image from a `multipart/form-data` body into `req.file`. Runs
 * after `authenticate`, so nobody can make the server buffer a file without
 * signing in. */
export const imageUpload: RequestHandler = (req, res, next) => {
  single(req, res, (error: unknown) => {
    if (error) {
      next(toAppError(error));
      return;
    }
    if (!req.file) {
      next(new ValidationError({ file: "Choose an image" }));
      return;
    }
    next();
  });
};
