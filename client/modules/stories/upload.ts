// Story files (14B, PRD §7.3): sent to the server in pieces, each one
// confirmed, so the progress is what really arrived and a slow or flaky
// connection only ever sends a lost piece again (owner, 2026-12-30).
import { api, ApiError } from "~/lib/api-client";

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

/** Piece sizes: start small, double while pieces are quick, halve when
 * they are slow or fail (the server takes at most 2 MB). */
const MIN_PIECE = 64 * 1024;
const FIRST_PIECE = 256 * 1024;
const MAX_PIECE = 2 * 1024 * 1024;
/** A piece that takes longer is given up and sent again, smaller. */
const PIECE_TIMEOUT_MS = 30_000;
/** Failures in a row before the file shows "Failed" (Retry starts over). */
const MAX_FAILURES = 6;

/** Worth sending again: no answer, a timeout, or the server busy or down;
 * not a refusal (a bad file, no store). */
const retryable = (error: unknown) =>
  !(error instanceof ApiError) ||
  error.status === 0 ||
  error.status === 408 ||
  error.status === 429 ||
  error.status >= 500;

/** Waits `ms`, and while the device is offline, until it is back. */
async function pause(ms: number): Promise<void> {
  await new Promise((done) => setTimeout(done, ms));
  if (navigator.onLine) return;
  await new Promise<void>((done) =>
    window.addEventListener("online", () => done(), { once: true }),
  );
}

/** Runs `send` again after a growing pause while it fails in a way worth
 * retrying, `MAX_FAILURES` times at most. */
async function withRetries<T>(
  send: () => Promise<T>,
  onFailure?: () => void,
): Promise<T> {
  for (let failures = 0; ;) {
    try {
      return await send();
    } catch (error) {
      failures++;
      if (!retryable(error) || failures >= MAX_FAILURES) throw error;
      onFailure?.();
      await pause(Math.min(15_000, 1000 * 2 ** (failures - 1)));
    }
  }
}

/** A story video's two sizes (owner, 2027-01-01): most phones get 720p and
 * a slow connection 480p (`mediaOf`). */
const VIDEO_SIDES = { media: 720, mediaLow: 480 } as const;

/** A video re-encoded for phones: H.264 with its shorter side at most `side`
 * px and its index first, so it streams from the first bytes and plays on
 * every phone, and uploads several times smaller than the camera's file.
 * `null` when this browser can't (no WebCodecs, a track it can't encode), so
 * nothing is ever lost, sound included. */
async function toStreamable(
  file: Blob,
  side: number,
  onProgress: (progress: number) => void,
): Promise<File | null> {
  try {
    const m = await import("mediabunny");
    const output = new m.Output({
      format: new m.Mp4OutputFormat({ fastStart: "in-memory" }),
      target: new m.BufferTarget(),
    });
    const conversion = await m.Conversion.init({
      input: new m.Input({
        source: new m.BlobSource(file),
        formats: m.ALL_FORMATS,
      }),
      output,
      video: (track) => ({
        codec: "avc",
        // About 1.5 Mbit/s at 720p, 0.7 at 480p.
        quality: m.QUALITY_MEDIUM,
        forceTranscode: true,
        ...(track.displayWidth <= track.displayHeight
          ? { width: Math.min(side, track.displayWidth) }
          : { height: Math.min(side, track.displayHeight) }),
      }),
      audio: { codec: "aac" },
    });
    if (!conversion.isValid || conversion.discardedTracks.length) return null;
    conversion.onProgress = onProgress;
    await conversion.execute();
    const buffer = output.target.buffer;
    return buffer
      ? new File([buffer], "story.mp4", { type: "video/mp4" })
      : null;
  } catch {
    return null;
  }
}

/** Uploads a story's file: a photo as it is (shrunk if big), a video in its
 * two sizes when the browser can make them, else as it is. Making them
 * counts for the first third of `onProgress`, the upload for the rest. */
export async function uploadStory(
  file: File,
  onProgress: (progress: number) => void,
): Promise<{ media: string; mediaLow?: string }> {
  if (!VIDEO_TYPES.includes(file.type)) {
    return { media: await uploadStoryFile(file, onProgress) };
  }
  let shown = 0;
  const report = (p: number) => onProgress((shown = p));
  const hd = await toStreamable(file, VIDEO_SIDES.media, (p) => report(p / 4));
  // From the 720p file: far quicker to read than the camera's.
  const sd =
    hd &&
    (await toStreamable(hd, VIDEO_SIDES.mediaLow, (p) =>
      report(1 / 4 + p / 12),
    ));
  if (!hd || !sd) {
    const from = shown;
    return {
      media: await uploadStoryFile(file, (p) => report(from + (1 - from) * p)),
    };
  }
  const share = hd.size / (hd.size + sd.size);
  const media = await uploadStoryFile(hd, (p) =>
    report(1 / 3 + (2 / 3) * share * p),
  );
  const mediaLow = await uploadStoryFile(sd, (p) =>
    report(1 / 3 + (2 / 3) * (share + (1 - share) * p)),
  );
  return { media, mediaLow };
}

/** Uploads one file; `onProgress` gets 0 to 1, the share the server has
 * confirmed. Resolves to its URL. */
export async function uploadStoryFile(
  file: File,
  onProgress: (progress: number) => void,
): Promise<string> {
  const body = PHOTO_TYPES.includes(file.type) ? await shrinkPhoto(file) : file;
  const { id } = await withRetries(() =>
    api.post<{ id: string }>("/uploads/chunked", {
      contentType: body.type,
      size: body.size,
    }),
  );
  let received = 0;
  let piece = FIRST_PIECE;
  while (received < body.size) {
    const from = received;
    const started = performance.now();
    ({ received } = await withRetries(
      () =>
        api.put<{ received: number }>(
          `/uploads/chunked/${id}?offset=${from}`,
          body.slice(from, from + piece, "application/octet-stream"),
          { signal: AbortSignal.timeout(PIECE_TIMEOUT_MS) },
        ),
      () => (piece = Math.max(MIN_PIECE, piece / 2)),
    ));
    onProgress(received / body.size);
    const took = performance.now() - started;
    if (took < 1500) piece = Math.min(MAX_PIECE, piece * 2);
    else if (took > 5000) piece = Math.max(MIN_PIECE, piece / 2);
  }
  const { url } = await withRetries(() =>
    api.post<{ url: string }>(`/uploads/chunked/${id}/complete`),
  );
  return url;
}
