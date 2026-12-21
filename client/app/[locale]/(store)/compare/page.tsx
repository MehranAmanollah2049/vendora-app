import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";

import { getT } from "~/i18n/get-t";
import type { Locale } from "~/i18n/routing";
import { fetchPublic } from "~/lib/api-server";
import type { Comparison } from "~/modules/products/types";
import { CompareView } from "~/views/compare/compare-view";

type Props = PageProps<"/[locale]/compare">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getT((await params).locale as Locale, "compare");
  return { title: t("heading") };
}

export default async function ComparePage({ params, searchParams }: Props) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const { ids } = await searchParams;
  // Without two there is nothing to ask for: the tray may know them.
  const loaded =
    typeof ids === "string" && ids.includes(",")
      ? await fetchPublic<Comparison>(
          `/products/compare?ids=${encodeURIComponent(ids)}`,
          locale,
        )
      : undefined;
  return <CompareView key={String(ids)} loaded={loaded} />;
}
