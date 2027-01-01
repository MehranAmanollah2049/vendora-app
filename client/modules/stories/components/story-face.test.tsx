import { expect, it } from "vitest";

import { fitMedia } from "./story-face";

const frame = (width: number, height: number) => {
  const el = document.createElement("video");
  Object.defineProperties(el, {
    clientWidth: { value: width },
    clientHeight: { value: height },
  });
  return el;
};

it("fills the frame only when that crops at most a fifth", () => {
  const fills = (el: HTMLElement, w: number, h: number) => {
    fitMedia(el, w, h);
    return el.hasAttribute("data-fill");
  };
  // A 9:16 video on a screen with Safari's bars (iOS 18) and a tall one.
  expect(fills(frame(430, 739), 1080, 1920)).toBe(true);
  expect(fills(frame(430, 932), 1080, 1920)).toBe(true);
  // A square photo or a landscape video still shows whole.
  expect(fills(frame(430, 739), 1080, 1080)).toBe(false);
  expect(fills(frame(430, 739), 1920, 1080)).toBe(false);
});
