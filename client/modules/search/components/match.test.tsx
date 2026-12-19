import { render } from "@testing-library/react";
import { expect, it } from "vitest";

import { Match } from "./match";

const bold = (text: string, q: string) => {
  const { container, unmount } = render(<Match text={text} q={q} />);
  expect(container.textContent).toBe(text);
  const found = [...container.querySelectorAll("b")].map((b) => b.textContent);
  unmount();
  return found;
};

it("marks the start of each matching word, as the server matches", () => {
  expect(bold("Sony WH-1000XM6", "sony wh")).toEqual(["Sony", "WH"]);
  expect(bold("Sony headphones", "HEAD")).toEqual(["head"]);
  expect(bold("Sony headphones", "phones")).toEqual([]);
  expect(bold("L'Oréal Paris", "ore")).toEqual(["Oré"]);
  expect(bold("ایرپادز پرو ۳", "ايرپ 3")).toEqual(["ایرپ", "۳"]);
});
