import { useQuery } from "@tanstack/react-query";
import { useLocale } from "next-intl";

import { api } from "~/lib/api-client";

import { brandKeys } from "./keys";
import type { BrandIndex } from "./types";

/** Every brand at once: searching and filtering them needs no request. */
export function useBrands() {
  return useQuery({
    queryKey: brandKeys.index(useLocale()),
    queryFn: ({ signal }) => api.get<BrandIndex>("/brands", { signal }),
    staleTime: 60_000,
  });
}
