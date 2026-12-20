import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";

import { RichText } from "./rich-text";

it("draws paragraphs, lists and bold, and leaves HTML as text", () => {
  const { container } = render(
    <RichText
      text={"Brand new.\n\n- **RAM:** 12 GB\n- 5 * 3 ** 2\n\n<b>Hi</b> - there"}
    />,
  );
  expect(container.querySelectorAll("p")).toHaveLength(2);
  expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual([
    "RAM: 12 GB",
    "5 * 3 ** 2",
  ]);
  expect(container.querySelector("strong")).toHaveTextContent("RAM:");
  expect(container.querySelector("b")).toBeNull();
  expect(container).toHaveTextContent("<b>Hi</b> - there");
});
