import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";

import { Swap } from "./swap";

it("replaces the old content at once", () => {
  const { rerender } = render(<Swap id="loading">Loading</Swap>);
  rerender(<Swap id="ready">Data</Swap>);
  expect(screen.queryByText("Loading")).toBeNull();
  expect(screen.getByText("Data")).toBeVisible();
});
