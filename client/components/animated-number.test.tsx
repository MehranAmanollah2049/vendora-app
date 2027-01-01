import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { AnimatedNumber, travel, visualOrder } from "./animated-number";

const wrap = (locale: string, ui: ReactNode) => (
  <NextIntlClientProvider locale={locale} messages={{}}>
    {ui}
  </NextIntlClientProvider>
);
/** What the counter shows: each column's landed digit, open columns only. */
const landed = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLElement>("[aria-hidden] > span")]
    .filter((column) => !column.hasAttribute("data-lead"))
    .map((column) => {
      const strip = column.querySelector<HTMLElement>("[data-strip]");
      if (!strip) return column.textContent;
      const y = Number(/-?[\d.]+/.exec(strip.style.transform || "0")![0]);
      return strip.textContent!.split("\n")[Math.round((-y * 11) / 100)];
    })
    .join("");
/** A page that opened a while ago: numbers land at once. */
function settled(path: string) {
  const clock = vi.spyOn(performance, "now").mockReturnValue(1000);
  window.history.replaceState(null, "", path);
  render(wrap("en", <AnimatedNumber value={0} />));
  clock.mockReturnValue(5000);
  return clock;
}

describe("AnimatedNumber", () => {
  it("lands on the value in the locale's digits", () => {
    const clock = settled("/digits");
    const { container } = render(wrap("fa", <AnimatedNumber value={1250} />));
    expect(landed(container)).toBe("۱٬۲۵۰");
    screen.getByText("۱٬۲۵۰", { selector: ".sr-only" });
    clock.mockRestore();
  });

  it("formats cents as money and follows a new value", () => {
    const clock = settled("/money");
    const { container, rerender } = render(
      wrap("en", <AnimatedNumber value={1250} money />),
    );
    expect(landed(container)).toBe("$12.50");
    rerender(wrap("en", <AnimatedNumber value={104900} money />));
    expect(
      screen.getByText("$1,049.00", { selector: ".sr-only" }),
    ).toBeTruthy();
    clock.mockRestore();
  });

  it("lands at once when it is off screen as its page opens", () => {
    let report: IntersectionObserverCallback = () => {};
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(callback: IntersectionObserverCallback) {
          report = callback;
        }
        observe() {}
        unobserve() {}
      },
    );
    window.history.replaceState(null, "", "/opening");
    const { container } = render(wrap("en", <AnimatedNumber value={1250} />));
    expect(landed(container)).not.toBe("1,250");
    const root = container.querySelector("[aria-hidden]")!;
    report(
      [{ target: root, isIntersecting: false } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    );
    expect(landed(container)).toBe("1,250");
    expect(root.hasAttribute("data-still")).toBe(true);
    vi.unstubAllGlobals();
  });

  it("rolls each column its own short way, like a counter", () => {
    // 0 → 1,049: the last digits spin one more turn, the first just rolls.
    expect(travel(0, 9, 0, 1049)).toBe(19);
    expect(travel(0, 0, 2, 1049)).toBe(10);
    expect(travel(0, 1, 3, 1049)).toBe(1);
    // 9 → 10 rolls on up; 10 → 9 rolls back down.
    expect(travel(9, 0, 0, 1)).toBe(1);
    expect(travel(0, 9, 0, -1)).toBe(-1);
  });

  it("lays right-to-left prices out as they read", () => {
    expect(visualOrder("\u200f۱٬۰۴۹٫۰۰\u00a0US$")).toBe("US$\u00a0۱٬۰۴۹٫۰۰");
    expect(visualOrder("\u200e$۱٬۰۴۹٫۰۰")).toBe("$۱٬۰۴۹٫۰۰");
    expect(visualOrder("1,200%")).toBe("1,200%");
  });

  it("counts up from 0 only while its page opens", () => {
    const clock = vi.spyOn(performance, "now").mockReturnValue(5000);
    window.history.replaceState(null, "", "/one");
    const opening = render(wrap("en", <AnimatedNumber value={1049} />));
    // It starts on a lone 0: the columns before it have no width yet.
    expect(landed(opening.container)).toBe("0");

    // Later on the same page, or back on it: the number is just there.
    clock.mockReturnValue(8000);
    const later = render(wrap("en", <AnimatedNumber value={1049} />));
    expect(landed(later.container)).toBe("1,049");
    clock.mockRestore();
  });
});
