import { getTranslations } from "next-intl/server";

import type { Locale } from "./routing";
import { withPersianDigits } from "./use-t";

/** Server `getTranslations` with Persian digits in RTL (see `useT`). */
export async function getT(locale: Locale, namespace?: string) {
  const t = await getTranslations({ locale, namespace });
  return withPersianDigits(t, locale);
}
