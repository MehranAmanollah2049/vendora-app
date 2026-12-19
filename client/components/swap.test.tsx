import { render, screen, waitFor } from "@testing-library/react";
import { expect, it } from "vitest";

import { Swap } from "./swap";

it("fades the old content out instead of cutting it, then drops it", async () => {
  const { rerender } = render(<Swap id="loading">Loading</Swap>);
  expect(screen.getByText("Loading")).toHaveStyle({ opacity: 1 });
  rerender(<Swap id="ready">Data</Swap>);
  expect(screen.getByText("Loading")).toBeInTheDocument();
  expect(Number(screen.getByText("Data").style.opacity)).toBeLessThan(0.1);
  await waitFor(() => expect(screen.queryByText("Loading")).toBeNull());
  expect(screen.getByText("Data")).toHaveStyle({ opacity: 1 });
});
