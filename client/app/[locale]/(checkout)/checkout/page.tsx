import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { getT } from "~/i18n/get-t";
import type { Locale } from "~/i18n/routing";
import { CheckoutView } from "~/views/checkout/checkout-view";

type Props = PageProps<"/[locale]/checkout">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getT((await params).locale as Locale, "checkout");
  return { title: t("title") };
}

export default async function CheckoutPage({ params }: Props) {
  setRequestLocale((await params).locale);
  return (
    // It reads the step from the URL, which a static page doesn't know.
    <Suspense>
      <CheckoutView />
    </Suspense>
  );
}
