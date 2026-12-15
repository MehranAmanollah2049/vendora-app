import { act, fireEvent, render, screen } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, describe, expect, it } from "vitest";

import { Toaster } from "./sonner";

async function setup() {
  render(
    <>
      <button type="button">Elsewhere</button>
      <Toaster dir="ltr" closeLabel="Close" />
    </>,
  );
  act(() => {
    toast.success("One");
    toast.success("Two");
  });
  await screen.findByText("Two");
  const list = document.querySelector<HTMLElement>("[data-sonner-toaster]")!;
  const front = () =>
    document.querySelector<HTMLElement>("[data-sonner-toast]")!;
  // Hovering the stack spreads it (Sonner).
  fireEvent.mouseEnter(list);
  expect(front().dataset.expanded).toBe("true");
  return { list, front };
}

afterEach(() => act(() => toast.dismiss()));

describe("Toaster collapse", () => {
  it("collapses when the user taps or clicks outside the stack", async () => {
    const { front } = await setup();
    act(() => {
      document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    });
    expect(front().dataset.expanded).toBe("false");
  });

  it("collapses when focus leaves the toasts", async () => {
    const { list, front } = await setup();
    fireEvent.focusOut(list, {
      relatedTarget: document.querySelector("button"),
    });
    expect(front().dataset.expanded).toBe("false");
  });

  it("collapses after a drag that ends outside the stack", async () => {
    const { list, front } = await setup();
    fireEvent.pointerDown(list);
    fireEvent.mouseLeave(list); // ignored by Sonner mid-drag
    expect(front().dataset.expanded).toBe("true");
    fireEvent.pointerUp(list);
    await act(() => new Promise((done) => requestAnimationFrame(done)));
    expect(front().dataset.expanded).toBe("false");
  });
});
