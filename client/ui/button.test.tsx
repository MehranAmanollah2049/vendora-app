import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Button, buttonVariants } from "./button";
import { Ripple } from "./ripple";

describe("Button ripple", () => {
  it("spawns a ripple at the press point that reaches the far corner", () => {
    render(<Button>Go</Button>);
    const button = screen.getByRole("button");
    const layer = button.querySelector("span[aria-hidden]") as HTMLElement;
    layer.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 100, height: 40 }) as DOMRect;

    fireEvent.pointerDown(button, { clientX: 10, clientY: 10, button: 0 });
    const dot = layer.querySelector(".btn-ripple") as HTMLElement;
    const r = Math.hypot(90, 30);
    expect(parseFloat(dot.style.width)).toBeCloseTo(2 * r, 2);
    expect(parseFloat(dot.style.left)).toBeCloseTo(10 - r, 2);

    // It holds while pressed and fades only once released.
    expect(dot).not.toHaveClass("is-out");
    fireEvent.pointerUp(window);
    expect(dot).toHaveClass("is-out");
  });

  it("works on a link that looks like a button", () => {
    render(
      <a href="#x" className={buttonVariants()}>
        <Ripple />
        Go
      </a>,
    );
    fireEvent.pointerDown(screen.getByRole("link"), { button: 0 });
    expect(document.querySelector(".btn-ripple")).not.toBeNull();
  });

  it("does not ripple a disabled button", () => {
    render(<Button disabled>Go</Button>);
    fireEvent.pointerDown(screen.getByRole("button"), { button: 0 });
    expect(document.querySelector(".btn-ripple")).toBeNull();
  });
});

it("keeps the label while loading when an icon can make way", () => {
  const { rerender } = render(
    <Button loading icon={<i data-testid="icon" />}>
      Google
    </Button>,
  );
  expect(screen.getByText("Google")).not.toHaveClass("opacity-0");
  expect(screen.getByTestId("icon").parentElement).toHaveClass("opacity-0");
  rerender(<Button loading>Continue</Button>);
  expect(screen.getByText("Continue")).toHaveClass("opacity-0");
});
