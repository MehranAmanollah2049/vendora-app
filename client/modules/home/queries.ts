import { useQuery } from "@tanstack/react-query";
import { useLocale } from "next-intl";

import { api } from "~/lib/api-client";

import { homeKeys } from "./keys";
import type { Home } from "./types";

export function useHome() {
  return useQuery({
    queryKey: homeKeys.page(useLocale()),
    queryFn: ({ signal }) => api.get<Home>("/home", { signal }),
    staleTime: 60_000,
  });
}
