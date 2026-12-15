import { renderHook } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";

import { localizeDigits } from "~/lib/numbers";

import { useT } from "./use-t";

const messages = {
  m: { count: "{n} items", plural: "{n, plural, other {# left}}" },
};

function setup(locale: string) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <NextIntlClientProvider locale={locale} messages={messages}>
      {children}
    </NextIntlClientProvider>
  );
  return renderHook(() => useT("m"), { wrapper }).result.current;
}

describe("useT", () => {
  it("prints Persian digits in every RTL locale, in values and plurals", () => {
    for (const locale of ["fa", "ar", "ckb"]) {
      const t = setup(locale);
      expect(t("count", { n: 1234 })).toBe("۱۲۳۴ items");
      expect(t("plural", { n: 12 })).toBe("۱۲ left");
    }
  });

  it("leaves English alone", () => {
    expect(setup("en")("count", { n: 1234 })).toBe("1234 items");
  });

  it("converts Arabic-Indic digits too", () => {
    expect(localizeDigits("١٢ و 34", "ckb")).toBe("۱۲ و ۳۴");
  });
});
