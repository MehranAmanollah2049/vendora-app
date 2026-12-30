import { afterEach, expect, it, vi } from "vitest";

import { ApiError } from "~/lib/api-client";

import {
  MAX_PHOTO_BYTES,
  MAX_VIDEO_BYTES,
  problemOf,
  uploadStoryFile,
} from "./upload";

const post = vi.fn();
const put = vi.fn();
vi.mock("~/lib/api-client", () => ({
  api: {
    post: (...args: unknown[]) => post(...args),
    put: (...args: unknown[]) => put(...args),
  },
  ApiError: class extends Error {
    constructor(readonly status: number) {
      super();
    }
  },
}));

afterEach(() => {
  vi.useRealTimers();
  post.mockReset();
  put.mockReset();
});

const file = (type: string, size: number) => {
  const f = new File(["x"], "f", { type });
  Object.defineProperty(f, "size", { value: size });
  return f;
};

it("checks a story file's type and size before it uploads", () => {
  expect(problemOf(file("image/png", MAX_PHOTO_BYTES))).toBeNull();
  expect(problemOf(file("image/webp", MAX_PHOTO_BYTES + 1))).toBe("photoSize");
  expect(problemOf(file("video/mp4", MAX_VIDEO_BYTES))).toBeNull();
  expect(problemOf(file("video/quicktime", MAX_VIDEO_BYTES + 1))).toBe(
    "videoSize",
  );
  expect(problemOf(file("image/gif", 10))).toBe("type");
});

it("sends pieces, carries on from what the server confirms, and retries a lost one", async () => {
  vi.useFakeTimers();
  const clip = new File([new Uint8Array(600 * 1024)], "clip.mp4", {
    type: "video/mp4",
  });
  post.mockImplementation((path: string) =>
    Promise.resolve(
      path.endsWith("/complete")
        ? { url: "/api/v1/uploads/x.mp4" }
        : { id: "u1" },
    ),
  );
  let server = 0;
  let lost = false;
  put.mockImplementation((path: string, piece: Blob) => {
    const offset = Number(new URL(path, "http://x").searchParams.get("offset"));
    // The second piece arrives, but its answer is lost once.
    if (offset > 0 && !lost) {
      lost = true;
      server += piece.size;
      return Promise.reject(new TypeError("Network request failed"));
    }
    if (offset === server) server += piece.size;
    return Promise.resolve({ received: server });
  });
  const seen: number[] = [];
  const done = uploadStoryFile(clip, (p) => seen.push(p));
  await vi.runAllTimersAsync();

  await expect(done).resolves.toBe("/api/v1/uploads/x.mp4");
  expect(server).toBe(clip.size);
  expect(seen.at(-1)).toBe(1);
  // Only ever forward.
  expect(seen).toEqual([...seen].sort((a, b) => a - b));
  expect(post).toHaveBeenCalledWith("/uploads/chunked", {
    contentType: "video/mp4",
    size: clip.size,
  });
});

it("gives up at once when the server refuses", async () => {
  const Refusal = ApiError as unknown as new (status: number) => Error;
  post.mockRejectedValue(new Refusal(403));
  await expect(
    uploadStoryFile(file("video/mp4", 10), () => {}),
  ).rejects.toBeInstanceOf(ApiError);
  expect(post).toHaveBeenCalledTimes(1);
});
