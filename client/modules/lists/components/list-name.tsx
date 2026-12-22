"use client";

import { AnimatedNumber } from "~/components/animated-number";
import { useT } from "~/i18n/use-t";

import type { FavoriteList } from "../types";

/** "Favorites" in the page's language; own lists as they were named. */
export function useListName() {
  const t = useT("lists");
  return (list: FavoriteList) => (list.isDefault ? t("favorites") : list.name);
}

/** "N products", the number rolling. */
export function ListCount({ count }: { count: number }) {
  const t = useT("lists");
  return t.rich("count", { count, n: () => <AnimatedNumber value={count} /> });
}
