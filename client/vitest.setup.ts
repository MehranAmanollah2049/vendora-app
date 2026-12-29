import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import { afterEach, vi } from "vitest";

import { forgetCookies } from "~/lib/api-client";

// The first render of a whole page can take a second on a busy computer.
configure({ asyncUtilTimeout: 4000 });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

// jsdom has no matchMedia; the Button ripple reads prefers-reduced-motion.
window.matchMedia ??= (query: string) =>
  ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }) as unknown as MediaQueryList;

// The app reads cookies once per task (lib/api-client.ts) and only changes
// them in later tasks; tests write and render in one go, so a write here
// is seen at once.
const cookie = Object.getOwnPropertyDescriptor(Document.prototype, "cookie")!;
Object.defineProperty(Document.prototype, "cookie", {
  ...cookie,
  set(value: string) {
    cookie.set!.call(this, value);
    forgetCookies();
  },
});
