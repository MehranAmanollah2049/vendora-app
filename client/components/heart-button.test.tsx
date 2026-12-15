import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { HeartButton } from "./heart-button";

const burst = (c: HTMLElement) => c.querySelectorAll(".heart-burst i").length;

describe("HeartButton", () => {
  it("bursts only when it turns saved, and again on every new save", () => {
    const { container, rerender } = render(<HeartButton saved label="Save" />);
    expect(burst(container)).toBe(0); // loaded saved: no animation

    rerender(<HeartButton saved={false} label="Save" />);
    expect(burst(container)).toBe(0); // unsave: no burst
    expect(container.querySelector("button")).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    rerender(<HeartButton saved label="Save" />);
    expect(burst(container)).toBe(6);
    const first = container.querySelector(".heart");

    rerender(<HeartButton saved={false} label="Save" />);
    rerender(<HeartButton saved label="Save" />);
    expect(container.querySelector(".heart")).not.toBe(first); // remounted, so it replays
  });
});
