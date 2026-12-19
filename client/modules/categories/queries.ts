import { useQuery } from "@tanstack/react-query";
import { useLocale } from "next-intl";

import { listCategories } from "./api";

export const categoryKeys = {
  all: ["categories"] as const,
  tree: (locale: string) => [...categoryKeys.all, "tree", locale] as const,
};

export function useCategories() {
  return useQuery({
    queryKey: categoryKeys.tree(useLocale()),
    queryFn: ({ signal }) => listCategories(signal),
    staleTime: 5 * 60_000,
  });
}
