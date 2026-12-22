// Turns an uploaded file into a safe stored image (PRD §6, as inventory-app):
// only a real JPEG, PNG or WebP gets through, decided from its bytes (never
// the name or the MIME type the browser sent), and what's stored is a fresh
// WebP the server drew itself, with every bit of metadata dropped.
import sharp, { type Metadata } from "sharp";

import { AppError } from "../../lib/errors.js";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const IMAGE_CONTENT_TYPE = "image/webp";
const AVATAR_SIDE = 512;
/** A 5 MB PNG can unpack to gigabytes; refuse anything past 40 megapixels
 * before decoding it. */
const MAX_PIXELS = 40_000_000;

const ACCEPTED = new Set(["jpeg", "png", "webp"]);

export class UnsupportedImageError extends AppError {
  constructor() {
    super(415, "UNSUPPORTED_MEDIA", "Use a JPEG, PNG or WebP image");
  }
}

/** Checks the file's own signature first, so other formats (SVG, TIFF,
 * HEIC…) never reach a decoder at all. */
function hasAcceptedSignature(data: Buffer): boolean {
  const jpeg = data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
  const png = data
    .subarray(0, 8)
    .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const webp =
    data.subarray(0, 4).toString("latin1") === "RIFF" &&
    data.subarray(8, 12).toString("latin1") === "WEBP";
  return jpeg || png || webp;
}

/** A square avatar, cropped around the centre.
 * shortcut: avatars only; product, banner and logo shapes join with the
 * seller tasks (PRD §14.8 transparency check for products). */
export async function toAvatarImage(data: Buffer): Promise<Buffer> {
  if (!hasAcceptedSignature(data)) throw new UnsupportedImageError();

  let metadata: Metadata;
  try {
    metadata = await sharp(data).metadata();
  } catch {
    throw new UnsupportedImageError();
  }
  if (!ACCEPTED.has(metadata.format)) throw new UnsupportedImageError();
  if (metadata.width * metadata.height > MAX_PIXELS) {
    throw new AppError(
      413,
      "PAYLOAD_TOO_LARGE",
      "The image is too large. Use one under 40 megapixels",
    );
  }

  try {
    return await sharp(data, { limitInputPixels: MAX_PIXELS })
      // Apply the camera's rotation before its EXIF is dropped.
      .rotate()
      .resize({
        width: AVATAR_SIDE,
        height: AVATAR_SIDE,
        fit: "cover",
        withoutEnlargement: true,
      })
      // sharp writes no metadata unless asked to (EXIF, GPS, ICC…).
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    // A header that parses over a body that doesn't decode.
    throw new UnsupportedImageError();
  }
}
