import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { EarlyClicks } from "./early-clicks";

it("presses again the button pressed before React ran, once", () => {
  const onClick = vi.fn<() => void>();
  render(<button onClick={onClick}>Menu</button>);
  const end = vi.fn<() => void>();
  window.endEarlyClicks = end;
  window.earlyClick = screen.getByRole("button");
  const { unmount } = render(<EarlyClicks />);
  expect(onClick).toHaveBeenCalledOnce();
  expect(end).toHaveBeenCalledOnce();
  unmount();
  render(<EarlyClicks />);
  expect(onClick).toHaveBeenCalledOnce();
});
