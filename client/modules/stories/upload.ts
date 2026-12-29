// Story files (14B, PRD §7.3): photos through the server, re-encoded; videos
// straight to Vercel Blob with a token for the name the server gave them, or
// in one request to the server with the `local` storage driver.
import { put } from "@vercel/blob/client";

import { api } from "~/lib/api-client";

export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const VIDEO_TYPES = ["video/mp4", "video/quicktime"];
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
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

/** Uploads one file; `onProgress` gets 0 to 1. Resolves to its URL. */
export async function uploadStoryFile(
  file: File,
  onProgress: (progress: number) => void,
): Promise<string> {
  if (PHOTO_TYPES.includes(file.type)) {
    const { url } = await api.upload<{ url: string }>(
      "/uploads/images?kind=story",
      file,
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
