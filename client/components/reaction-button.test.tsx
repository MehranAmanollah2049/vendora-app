import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { particles, ReactionButton } from "./reaction-button";

const count = (c: HTMLElement) =>
  c.querySelectorAll(".reaction-particle").length;

describe("ReactionButton", () => {
  it("bursts only when it turns on, and again on every new save", () => {
    const { container, rerender } = render(
      <ReactionButton kind="save" on label="Save" />,
    );
    expect(count(container)).toBe(0); // loaded saved: no animation

    rerender(<ReactionButton kind="save" on={false} label="Save" />);
    expect(count(container)).toBe(0); // unsave: no burst
    expect(container.querySelector("button")).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    rerender(<ReactionButton kind="save" on label="Save" />);
    expect(count(container)).toBe(8);
    const first = container.querySelector(".reaction");

    rerender(<ReactionButton kind="save" on={false} label="Save" />);
    expect(container.querySelector(".reaction")).toBe(first);
    expect(count(container)).toBe(8); // a quick unsave lets the burst finish
    rerender(<ReactionButton kind="save" on label="Save" />);
    expect(container.querySelector(".reaction")).not.toBe(first); // replays
  });

  it("varies particles within range and per burst", () => {
    const a = particles(1);
    for (const p of a) {
      expect(Math.hypot(p.x, p.y)).toBeGreaterThanOrEqual(18 - 1e-9);
      expect(Math.hypot(p.x, p.y)).toBeLessThanOrEqual(28 + 1e-9);
      expect(p.size).toBeGreaterThanOrEqual(5);
      expect(p.size).toBeLessThanOrEqual(9);
    }
    expect(new Set(a.map((p) => p.size.toFixed(2))).size).toBeGreaterThan(3);
    expect(particles(2)[0]).not.toEqual(a[0]);
    expect(particles(1)).toEqual(a); // pure
  });
});
