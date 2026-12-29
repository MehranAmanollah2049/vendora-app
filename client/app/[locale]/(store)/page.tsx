import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { setRequestLocale } from "next-intl/server";

import type { Locale } from "~/i18n/routing";
import { fetchPublic } from "~/lib/api-server";
import { makeQueryClient } from "~/lib/query-client";
import { homeKeys } from "~/modules/home/keys";
import type { Home } from "~/modules/home/types";
import { storyKeys } from "~/modules/stories/keys";
import type { StoryRing } from "~/modules/stories/types";
import { HomeView } from "~/views/home/home-view";

// Also when the API was down: the page must not stay empty until the next
// build.
export const revalidate = 60;

export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const [home, stories] = await Promise.all([
    fetchPublic<Home>("/home", locale),
    fetchPublic<StoryRing[]>("/stories", locale),
  ]);
  const queryClient = makeQueryClient();
  if (home) queryClient.setQueryData(homeKeys.page(locale), home);
  if (stories) queryClient.setQueryData(storyKeys.feed(locale), stories);
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <HomeView />
    </HydrationBoundary>
  );
}
