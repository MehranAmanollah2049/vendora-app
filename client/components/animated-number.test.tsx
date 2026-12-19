import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type * as Motion from "motion/react";

import { AnimatedNumber } from "./animated-number";

const motion = vi.hoisted(() => ({ reduce: true, animate: vi.fn() }));
vi.mock("motion/react", async (load) => ({
  ...(await load<typeof Motion>()),
  animate: motion.animate,
  useReducedMotion: () => motion.reduce,
}));

beforeEach(() => {
  motion.reduce = true;
  motion.animate.mockReset().mockReturnValue({ stop() {} });
});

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

  it("counts up only while its page opens, in view or not", () => {
    motion.reduce = false;
    const clock = vi.spyOn(performance, "now").mockReturnValue(5000);
    const number = (
      <NextIntlClientProvider locale="en" messages={{}}>
        <AnimatedNumber value={7} />
      </NextIntlClientProvider>
    );
    window.history.replaceState(null, "", "/one");
    render(number);
    expect(motion.animate).toHaveBeenCalledWith(0, 7, expect.anything());

    // Later on the same page, or back on it: the number is just there.
    motion.animate.mockClear();
    clock.mockReturnValue(8000);
    const { container, rerender } = render(number);
    expect(motion.animate).not.toHaveBeenCalled();
    expect(container.querySelector("[aria-hidden]")).toHaveTextContent("7");

    // A change goes on from there, never from 0.
    rerender(
      <NextIntlClientProvider locale="en" messages={{}}>
        <AnimatedNumber value={9} />
      </NextIntlClientProvider>,
    );
    expect(motion.animate).toHaveBeenCalledWith(7, 9, expect.anything());

    // Another page opens.
    motion.animate.mockClear();
    window.history.replaceState(null, "", "/two");
    render(number);
    expect(motion.animate).toHaveBeenCalledWith(0, 7, expect.anything());
    clock.mockRestore();
  });
});
