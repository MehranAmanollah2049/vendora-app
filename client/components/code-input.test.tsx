import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import { CodeInput } from "./code-input";

function Harness() {
  const [value, setValue] = useState("");
  return (
    <>
      <CodeInput value={value} onChange={setValue} shake={0} label="Code" />
      <output>{value}</output>
    </>
  );
}

function setup(locale = "en") {
  render(
    <NextIntlClientProvider
      locale={locale}
      messages={{ auth: { code: { digit: "Digit {n} of {total}" } } }}
    >
      <Harness />
    </NextIntlClientProvider>,
  );
  return {
    user: userEvent.setup(),
    boxes: screen.getAllByRole<HTMLInputElement>("textbox"),
    value: () => screen.getByRole("status").textContent,
  };
}

describe("CodeInput", () => {
  it("moves forward while typing and back on Backspace", async () => {
    const { user, boxes, value } = setup();
    await user.click(boxes[0]!);
    await user.keyboard("12a3");
    expect(value()).toBe("123");
    expect(boxes[3]).toHaveFocus();
    await user.keyboard("{Backspace}");
    expect(value()).toBe("12");
    expect(boxes[2]).toHaveFocus();
    await user.keyboard("{ArrowLeft}9");
    expect(value()).toBe("19");
  });

  it("fills every box from a paste, whatever box it lands in", async () => {
    const { user, boxes, value } = setup();
    await user.click(boxes[2]!);
    await user.paste("Your code: 123 456");
    expect(value()).toBe("123456");
    expect(boxes[5]).toHaveFocus();
  });

  it("reads Persian digits, and shows them in an RTL locale", async () => {
    const { user, boxes, value } = setup("fa");
    await user.click(boxes[0]!);
    await user.keyboard("۴");
    await user.keyboard("2");
    expect(value()).toBe("42");
    expect(boxes.slice(0, 2).map((box) => box.value)).toEqual(["۴", "۲"]);
  });
});
