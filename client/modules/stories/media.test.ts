import { afterEach, expect, it, vi } from "vitest";

const story = (id: string, mediaLow: string | null = "/sd.mp4") => ({
  id,
  media: "/hd.mp4",
  mediaLow,
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetModules();
});

const load = () => import("./media");

const connection = (c: object) =>
  Object.defineProperty(navigator, "connection", {
    value: c,
    configurable: true,
  });

it("plays 480p where the browser reports a slow or data-saving connection", async () => {
  const { mediaOf } = await load();
  connection({ effectiveType: "4g", downlink: 10 });
  expect(mediaOf(story("a"))).toBe("/hd.mp4");
  connection({ effectiveType: "4g", downlink: 1.5 });
  expect(mediaOf(story("b"))).toBe("/sd.mp4");
  connection({ effectiveType: "3g" });
  expect(mediaOf(story("c"))).toBe("/sd.mp4");
  connection({ effectiveType: "4g", downlink: 10, saveData: true });
  expect(mediaOf(story("d"))).toBe("/sd.mp4");
  // A story keeps its first pick, and one without a copy plays its file.
  expect(mediaOf(story("a"))).toBe("/hd.mp4");
  expect(mediaOf(story("e", null))).toBe("/hd.mp4");
});

it("judges by the page's own downloads without it (Safari), and after a stall", async () => {
  connection(undefined as unknown as object);
  const entries = (kbPerMs: number) =>
    vi
      .spyOn(performance, "getEntriesByType")
      .mockReturnValue([
        {
          encodedBodySize: 100_000,
          responseStart: 0,
          responseEnd: 100_000 / kbPerMs,
        },
      ] as unknown as PerformanceEntryList);
  const { mediaOf, markStalled } = await load();
  entries(1_000); // 8 Mbit/s
  expect(mediaOf(story("a"))).toBe("/hd.mp4");
  entries(200); // 1.6 Mbit/s
  expect(mediaOf(story("b"))).toBe("/sd.mp4");
  entries(1_000);
  markStalled();
  expect(mediaOf(story("c"))).toBe("/sd.mp4");
});
