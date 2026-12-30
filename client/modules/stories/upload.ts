// Story files (14B, PRD §7.3): photos through the server, re-encoded; videos
// straight to Vercel Blob with a token for the name the server gave them, or
// in one request to the server with the `local` storage driver.
import { put } from "@vercel/blob/client";

import { api } from "~/lib/api-client";

export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const VIDEO_TYPES = ["video/mp4", "video/quicktime"];
/** Only to turn away a broken file: big photos shrink before they upload. */
export const MAX_PHOTO_BYTES = 50 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
/** Videos up to 30 s; half a second of slack for how players round. */
export const MAX_VIDEO_MS = 30_500;
export const MAX_FILES = 10;

export type FileProblem = "type" | "photoSize" | "videoSize" | "length";

/** What's wrong with a file before it uploads, if anything. */
export function problemOf(file: File): Exclude<FileProblem, "length"> | null {
  if (PHOTO_TYPES.includes(file.type)) {
    return file.size > MAX_PHOTO_BYTES ? "photoSize" : null;
  }
  if (VIDEO_TYPES.includes(file.type)) {
    return file.size > MAX_VIDEO_BYTES ? "videoSize" : null;
  }
  return "type";
}

/** A video's length in ms, read from its metadata in the browser. */
export function videoLength(url: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = document.createElement("video");
    probe.preload = "metadata";
    probe.onloadedmetadata = () => resolve(Math.round(probe.duration * 1000));
    probe.onerror = () => reject(new Error("Unreadable video"));
    probe.src = url;
  });
}

/** The longest side a story photo keeps (the server keeps the same). */
const PHOTO_SIDE = 2560;
/** Under Vercel's 4.5 MB request limit, with room for the form around it. */
const UPLOAD_BYTES = 4 * 1024 * 1024;

/** A photo of any size or shape, small enough to upload (owner,
 * 2026-12-30): at most 2560px on its longest side, as a JPEG (Safari can't
 * write WebP). One that already fits goes as it is. */
export async function shrinkPhoto(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  // Not one the browser reads: the server says what's wrong with it.
  if (!bitmap) return file;
  const scale = Math.min(1, PHOTO_SIDE / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size <= UPLOAD_BYTES) {
    bitmap.close();
    return file;
  }
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.9, 0.8, 0.7]) {
    const blob = await new Promise<Blob | null>((done) =>
      canvas.toBlob(done, "image/jpeg", quality),
    );
    if (blob && (blob.size <= UPLOAD_BYTES || quality === 0.7)) {
      return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", {
        type: "image/jpeg",
      });
    }
  }
  return file;
}

/** Uploads one file; `onProgress` gets 0 to 1. Resolves to its URL. */
export async function uploadStoryFile(
  file: File,
  onProgress: (progress: number) => void,
): Promise<string> {
  if (PHOTO_TYPES.includes(file.type)) {
    const { url } = await api.upload<{ url: string }>(
      "/uploads/images?kind=story",
      await shrinkPhoto(file),
      onProgress,
    );
    return url;
  }
  const { url, pathname, clientToken } = await api.post<{
    url: string;
    pathname: string;
    clientToken: string | null;
  }>("/uploads/videos/token", { contentType: file.type, size: file.size });
  if (clientToken) {
    await put(pathname, file, {
      access: "public",
      token: clientToken,
      contentType: file.type,
      multipart: file.size > 8 * 1024 * 1024,
      onUploadProgress: ({ percentage }) => onProgress(percentage / 100),
    });
    return url;
  }
  await api.upload(`/uploads/videos?key=${pathname}`, file, onProgress);
  return url;
}
