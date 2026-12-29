// Turns an uploaded file into a safe stored image (PRD §6, as inventory-app):
// only a real JPEG, PNG or WebP gets through, decided from its bytes (never
// the name or the MIME type the browser sent), and what's stored is a fresh
// WebP the server drew itself, with every bit of metadata dropped.
import sharp, { type Metadata, type OutputInfo } from "sharp";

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

/** The header of a JPEG, PNG or WebP within the pixel limit, else the
 * error to answer. */
async function checkedMetadata(data: Buffer): Promise<Metadata> {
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
  return metadata;
}

/** A banner (10N): fit 1600px, kept whole, transparency kept (PRD §14.8
 * allows opaque ones too). */
export async function toBannerImage(data: Buffer): Promise<Buffer> {
  await checkedMetadata(data);
  try {
    return await sharp(data, { limitInputPixels: MAX_PIXELS })
      .rotate()
      .resize({
        width: PRODUCT_MAX_SIDE,
        height: PRODUCT_MAX_SIDE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    throw new UnsupportedImageError();
  }
}

/** A story photo (14B): any shape, kept whole, at most 2560px on its longest
 * side, so wide and tall photos stay sharp too (owner, 2026-12-30). */
export async function toStoryImage(data: Buffer): Promise<Buffer> {
  await checkedMetadata(data);
  try {
    return await sharp(data, { limitInputPixels: MAX_PIXELS })
      .rotate()
      .resize({
        width: 2560,
        height: 2560,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    throw new UnsupportedImageError();
  }
}

/** A square avatar or store logo, cropped around the centre. */
export async function toAvatarImage(data: Buffer): Promise<Buffer> {
  await checkedMetadata(data);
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

const PRODUCT_MIN_SIDE = 800;
const PRODUCT_MAX_SIDE = 1600;
/** A corner this transparent or more counts as see-through (of 255). */
const CLEAR_ALPHA = 8;

export class NotTransparentError extends AppError {
  constructor() {
    super(
      422,
      "IMAGE_NOT_TRANSPARENT",
      "Product photos need a transparent background (PNG or WebP)",
    );
  }
}

/**
 * A product photo (PRD §14.8): a PNG or WebP at least 800 × 800 with an
 * alpha channel and four see-through corners (a cut-out product), shrunk to
 * fit 1600px and stored as a WebP that keeps its transparency.
 */
export async function toProductImage(data: Buffer): Promise<Buffer> {
  const metadata = await checkedMetadata(data);
  if (metadata.format === "jpeg" || !metadata.hasAlpha) {
    throw new NotTransparentError();
  }
  if (Math.min(metadata.width, metadata.height) < PRODUCT_MIN_SIDE) {
    throw new AppError(
      422,
      "VALIDATION_ERROR",
      "Use a photo of at least 800 × 800 px",
      { fields: { file: "Use a photo of at least 800 × 800 px" } },
    );
  }

  let pixels: { data: Buffer; info: OutputInfo };
  try {
    // One decode: the corners are read from the pixels that get stored.
    pixels = await sharp(data, { limitInputPixels: MAX_PIXELS })
      .rotate()
      .resize({
        width: PRODUCT_MAX_SIDE,
        height: PRODUCT_MAX_SIDE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
  } catch {
    throw new UnsupportedImageError();
  }
  const { info } = pixels;
  const alphaAt = (x: number, y: number) =>
    pixels.data[(y * info.width + x) * info.channels + 3]!;
  const right = info.width - 1;
  const bottom = info.height - 1;
  const corners = [
    alphaAt(0, 0),
    alphaAt(right, 0),
    alphaAt(0, bottom),
    alphaAt(right, bottom),
  ];
  if (corners.some((alpha) => alpha > CLEAR_ALPHA)) {
    throw new NotTransparentError();
  }
  return sharp(pixels.data, { raw: info })
    .webp({ quality: 82, alphaQuality: 100 })
    .toBuffer();
}
