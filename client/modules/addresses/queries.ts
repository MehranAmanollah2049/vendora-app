import { useQuery } from "@tanstack/react-query";
import { useLocale } from "next-intl";

import { readCookie } from "~/lib/api-client";
import { PERSONAL } from "~/lib/query-client";

import { listAddresses, listCities } from "./api";

export const addressKeys = {
  all: ["addresses"] as const,
  list: () => [...addressKeys.all, "list"] as const,
  cities: (locale: string) => ["cities", locale] as const,
};

// The static page holds both the guest and the signed-in "Deliver to" (see
// `ByViewer`): each asks only for its own list.
const signedIn = () => readCookie("csrf_token") !== undefined;

export function useAddresses() {
  return useQuery({
    queryKey: addressKeys.list(),
    queryFn: ({ signal }) => listAddresses(signal),
    enabled: signedIn,
    meta: PERSONAL,
  });
}

export function useCities() {
  return useQuery({
    queryKey: addressKeys.cities(useLocale()),
    queryFn: ({ signal }) => listCities(signal),
    enabled: () => !signedIn(),
    meta: PERSONAL,
    staleTime: Infinity,
  });
}
