import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { ReviewsView } from "~/views/account/reviews-view";

export default async function AccountReviewsPage({
  params,
}: PageProps<"/[locale]/account/reviews">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    // Its tab and page live in the URL, read in the browser.
    <Suspense>
      <ReviewsView />
    </Suspense>
  );
}
