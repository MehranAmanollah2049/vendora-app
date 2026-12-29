import { HydrationBoundary } from "@tanstack/react-query";
import { setRequestLocale } from "next-intl/server";
import { createLoader } from "nuqs/server";

import type { Locale } from "~/i18n/routing";
import { storeListOf, storeParsers } from "~/modules/stores/params";
import { prefetchStores } from "~/modules/stores/prefetch";
import { prefetchStories } from "~/modules/stories/prefetch";
import { StoresView } from "~/views/stores/stores-view";

const loadParams = createLoader(storeParsers);

export default async function StoresPage({
  params,
  searchParams,
}: PageProps<"/[locale]/stores">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const list = storeListOf(await loadParams(searchParams));
  const [{ state }, stories] = await Promise.all([
    prefetchStores(list, locale),
    prefetchStories(locale),
  ]);
  return (
    <HydrationBoundary state={state}>
      <HydrationBoundary state={stories}>
        <StoresView />
      </HydrationBoundary>
    </HydrationBoundary>
  );
}
