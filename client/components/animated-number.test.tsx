import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { AnimatedNumber, visualOrder } from "./animated-number";

const wrap = (locale: string, ui: ReactNode) => (
  <NextIntlClientProvider locale={locale} messages={{}}>
    {ui}
  </NextIntlClientProvider>
);
const shown = (container: HTMLElement) =>
  container.querySelector("[aria-hidden]");
/** The first digit's rolling span: moved down while it waits to roll in. */
const firstDigit = (container: HTMLElement) =>
  shown(container)?.querySelector(":scope > span > span") as HTMLElement | null;

describe("AnimatedNumber", () => {
  it("lands on the value in the locale's digits", () => {
    const { container } = render(wrap("fa", <AnimatedNumber value={1250} />));
    expect(shown(container)).toHaveTextContent("۱٬۲۵۰");
    screen.getByText("۱٬۲۵۰", { selector: ".sr-only" });
  });

  it("formats cents as money and follows a new value", () => {
    const { container, rerender } = render(
      wrap("en", <AnimatedNumber value={1250} money />),
    );
    expect(shown(container)).toHaveTextContent("$12.50");
    rerender(wrap("en", <AnimatedNumber value={104900} money />));
    expect(
      screen.getByText("$1,049.00", { selector: ".sr-only" }),
    ).toBeTruthy();
  });

  it("lays right-to-left prices out as they read", () => {
    expect(visualOrder("\u200f۱٬۰۴۹٫۰۰\u00a0US$")).toBe("US$\u00a0۱٬۰۴۹٫۰۰");
    expect(visualOrder("\u200e$۱٬۰۴۹٫۰۰")).toBe("$۱٬۰۴۹٫۰۰");
    expect(visualOrder("1,200%")).toBe("1,200%");
  });

  it("rolls in only while its page opens", () => {
    const clock = vi.spyOn(performance, "now").mockReturnValue(5000);
    window.history.replaceState(null, "", "/one");
    const opening = render(wrap("en", <AnimatedNumber value={7} />));
    expect(firstDigit(opening.container)?.style.transform).toContain("100%");

    // Later on the same page, or back on it: the number is just there.
    clock.mockReturnValue(8000);
    const later = render(wrap("en", <AnimatedNumber value={7} />));
    expect(firstDigit(later.container)?.style.transform ?? "").not.toContain(
      "100%",
    );
    clock.mockRestore();
  });
});
