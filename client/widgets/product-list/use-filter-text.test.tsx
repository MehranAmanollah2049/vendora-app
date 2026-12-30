import { renderHook } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { expect, it } from "vitest";

import en from "~/messages/en.json";
import fa from "~/messages/fa.json";

import { useFilterText } from "./use-filter-text";

const textIn = (locale: "en" | "fa") =>
  renderHook(useFilterText, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <NextIntlClientProvider
        locale={locale}
        messages={locale === "en" ? en : fa}
      >
        {children}
      </NextIntlClientProvider>
    ),
  }).result.current;

it("shows US units in English and keeps the stored ones elsewhere", () => {
  const text = textIn("en");
  const kg = text.measure("kg");
  expect(kg.unit).toBe("lb");
  expect(kg.format(0.6)).toBe("1.3");
  // A typed 2 lb is kept as kg in the URL and shows as 2 lb again.
  expect(kg.toStored(2)).toBe(0.907);
  expect(kg.format(kg.toStored(2))).toBe("2");
  expect(text.amount("236 ml")).toBe("8 fl oz");
  expect(text.label("1 m")).toBe("3.3 ft");
  // Liters, inches and GB stay as they are.
  expect(text.measure("L").format(16)).toBe("16");
  expect(text.label("256 GB")).toBe("256 GB");

  const persian = textIn("fa");
  expect(persian.measure("kg").unit).toBe("کیلو");
  expect(persian.measure("kg").format(0.6)).toBe("۰٫۶");
  expect(persian.label("1 m")).toBe("۱ m");
});
