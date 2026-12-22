import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { getT } from "~/i18n/get-t";
import type { Locale } from "~/i18n/routing";
import { ResultView } from "~/views/checkout/result-view";

type Props = PageProps<"/[locale]/checkout/result">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getT((await params).locale as Locale, "checkout.result");
  return { title: t("pageTitle") };
}

export default async function CheckoutResultPage({ params }: Props) {
  setRequestLocale((await params).locale);
  return (
    // It reads the order from the URL, which a static page doesn't know.
    <Suspense>
      <ResultView />
    </Suspense>
  );
}
