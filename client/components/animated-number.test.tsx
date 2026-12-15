import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import type * as Motion from "motion/react";

import { AnimatedNumber } from "./animated-number";

// jsdom has no IntersectionObserver: treat everything as in view.
vi.mock("motion/react", async (load) => ({
  ...(await load<typeof Motion>()),
  useInView: () => true,
  useReducedMotion: () => true,
}));

function renderIn(locale: string, ui: ReactNode) {
  return render(
    <NextIntlClientProvider locale={locale} messages={{}}>
      {ui}
    </NextIntlClientProvider>,
  );
}

describe("AnimatedNumber", () => {
  it("lands on the value in the locale's digits", () => {
    const { container } = renderIn("fa", <AnimatedNumber value={1250} />);
    expect(container.querySelector("[aria-hidden]")).toHaveTextContent("۱٬۲۵۰");
    screen.getByText("۱٬۲۵۰", { selector: ".sr-only" });
  });

  it("formats cents as money and follows a new value", () => {
    const { container, rerender } = renderIn(
      "en",
      <AnimatedNumber value={1250} money />,
    );
    const shown = () => container.querySelector("[aria-hidden]");
    expect(shown()).toHaveTextContent("$12.50");
    rerender(
      <NextIntlClientProvider locale="en" messages={{}}>
        <AnimatedNumber value={104900} money />
      </NextIntlClientProvider>,
    );
    expect(shown()).toHaveTextContent("$1,049.00");
  });
});
