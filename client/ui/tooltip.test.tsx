import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Button } from "./button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "./tooltip";

function renderTip(disabled: boolean) {
  render(
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger render={<Button disabled={disabled} />}>
          1 TB
        </TooltipTrigger>
        <TooltipContent>Out of stock</TooltipContent>
      </Tooltip>
    </TooltipProvider>,
  );
  return screen.getByRole("button", { name: "1 TB" });
}

afterEach(() => vi.useRealTimers());

/** A touch pointerdown; jsdom's PointerEvent support is patchy. */
function tap(element: HTMLElement) {
  const event = new MouseEvent("pointerdown", { bubbles: true });
  Object.defineProperty(event, "pointerType", { value: "touch" });
  act(() => {
    element.dispatchEvent(event);
  });
}

describe("Tooltip on touch", () => {
  it("shows a disabled option's reason for ~2s after a tap", () => {
    vi.useFakeTimers();
    const button = renderTip(true);
    tap(button);
    expect(screen.getByText("Out of stock")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(2100));
    expect(screen.queryByText("Out of stock")).not.toBeInTheDocument();
  });

  it("stays closed when an enabled control is tapped", () => {
    const button = renderTip(false);
    tap(button);
    expect(screen.queryByText("Out of stock")).not.toBeInTheDocument();
  });
});
