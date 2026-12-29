import { expect, it } from "vitest";

import { MAX_PHOTO_BYTES, MAX_VIDEO_BYTES, problemOf } from "./upload";

const file = (type: string, size: number) => {
  const f = new File(["x"], "f", { type });
  Object.defineProperty(f, "size", { value: size });
  return f;
};

it("checks a story file's type and size before it uploads", () => {
  expect(problemOf(file("image/png", MAX_PHOTO_BYTES))).toBeNull();
  expect(problemOf(file("image/webp", MAX_PHOTO_BYTES + 1))).toBe("photoSize");
  // A video may be bigger than a photo.
  expect(problemOf(file("video/mp4", MAX_PHOTO_BYTES + 1))).toBeNull();
  expect(problemOf(file("video/quicktime", MAX_VIDEO_BYTES + 1))).toBe(
    "videoSize",
  );
  expect(problemOf(file("image/gif", 10))).toBe("type");
});
