import { render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { Swap } from "./swap";

const animate = vi.fn();
HTMLElement.prototype.animate = animate as never;
afterEach(() => animate.mockClear());

it("replaces the old content at once", () => {
  const { rerender } = render(<Swap id="loading">Loading</Swap>);
  rerender(<Swap id="ready">Data</Swap>);
  expect(screen.queryByText("Loading")).toBeNull();
  expect(screen.getByText("Data")).toBeVisible();
});

it("fades the new content in, but not what shows on the first render", () => {
  const { rerender } = render(<Swap id="ready">Cached</Swap>);
  expect(animate).not.toHaveBeenCalled();
  rerender(<Swap id="other">Data</Swap>);
  expect(animate).toHaveBeenCalledWith(
    [{ opacity: 0 }, { opacity: 1 }],
    expect.objectContaining({ duration: 220 }),
  );
});
