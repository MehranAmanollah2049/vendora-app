import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { SellerReviewsView } from "~/views/seller/reviews-view";

export default async function SellerReviewsPage({
  params,
}: PageProps<"/[locale]/seller/reviews">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    // The page lives in the URL.
    <Suspense>
      <SellerReviewsView />
    </Suspense>
  );
}
