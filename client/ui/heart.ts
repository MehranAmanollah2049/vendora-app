import type { IconSvgElement } from "./icon";

const OUTLINE =
  "M8.96173 18.9108C6.01943 16.5913 2 14 2 9.13704C2 4.2741 7.50016 0.825403 12 5.50057C16.4998 0.825403 22 4.2741 22 9.13704C22 14 17.9806 16.5913 15.0383 18.9108C14 19.7293 13 20.4999 12 20.4999C11 20.4999 10 19.7293 8.96173 18.9108Z";

/**
 * The one heart of the app (owner, 2026-12-29: Foodzy's): a rounded outline
 * with a small shine at the top right. In the Hugeicons shape, so `Icon`
 * draws it; `ReactionButton` fills it and turns the shine white.
 */
export const HeartIcon = [
  [
    "path",
    {
      d: OUTLINE,
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "0",
    },
  ],
  [
    "path",
    {
      d: "M15.2 7.6a2.6 2.6 0 0 1 2.4 2.4",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
] as unknown as IconSvgElement;
