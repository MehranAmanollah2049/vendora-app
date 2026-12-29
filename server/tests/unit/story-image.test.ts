import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { toStoryImage } from "../../src/modules/uploads/image.js";

const photo = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: "#1b2230" } })
    .png()
    .toBuffer();

describe("toStoryImage", () => {
  it("keeps a photo of any shape whole, up to 2560px on its longest side", async () => {
    const wide = await sharp(
      await toStoryImage(await photo(4000, 1000)),
    ).metadata();
    expect([wide.width, wide.height]).toEqual([2560, 640]);
    const tall = await sharp(
      await toStoryImage(await photo(900, 3600)),
    ).metadata();
    expect([tall.width, tall.height]).toEqual([640, 2560]);
    const small = await sharp(
      await toStoryImage(await photo(800, 600)),
    ).metadata();
    expect([small.width, small.height]).toEqual([800, 600]);
  });
});
