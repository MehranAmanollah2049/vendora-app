import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";

import { dirOf, type Locale } from "~/i18n/routing";
import { readCookie } from "~/lib/api-client";
import { localizeDigits } from "~/lib/numbers";
import { PERSONAL } from "~/lib/query-client";

import {
  deleteAddress,
  listAddresses,
  listCities,
  listCountries,
  saveAddress,
  setDefaultAddress,
} from "./api";
import type { Address } from "./types";

/** What the server keeps (PRD §7). */
export const MAX_ADDRESSES = 10;

export const addressKeys = {
  all: ["addresses"] as const,
  list: () => [...addressKeys.all, "list"] as const,
  cities: (locale: string) => ["cities", locale] as const,
  countries: (locale: string) => ["countries", locale] as const,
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

export function useCountries() {
  return useQuery({
    queryKey: addressKeys.countries(useLocale()),
    queryFn: ({ signal }) => listCountries(signal),
    staleTime: Infinity,
  });
}

/** "60 Meter St, Apt 4, Erbil 44001, Iraq". */
export function useAddressLine() {
  const { data } = useCountries();
  const locale = useLocale() as Locale;
  return ({
    line1,
    line2,
    city,
    postalCode,
    country,
  }: Pick<Address, "line1" | "city" | "country"> & {
    line2?: string | null;
    postalCode?: string | null;
  }) => {
    const parts = [
      line1,
      line2,
      [city, postalCode].filter(Boolean).join(" "),
      data?.find(({ code }) => code === country)?.name ?? country,
    ].filter(Boolean);
    // Each part keeps its own direction (U+2068, U+2069): an English street and
    // an Arabic city would mix up.
    return localizeDigits(
      parts
        .map((part) => `\u2068${part}\u2069`)
        .join(dirOf(locale) === "rtl" ? "، " : ", "),
      locale,
    );
  };
}

/** Done once the list has it too, so it can be chosen at once. */
export function useSaveAddress() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: saveAddress,
    onSuccess: () => client.invalidateQueries({ queryKey: addressKeys.list() }),
  });
}

export function useSetDefaultAddress() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: setDefaultAddress,
    // The Default pill moves at once.
    onMutate: async (id: string) => {
      await client.cancelQueries({ queryKey: addressKeys.list() });
      client.setQueryData<Address[]>(addressKeys.list(), (all) =>
        all?.map((a) => ({ ...a, isDefault: a.id === id })),
      );
    },
    onSettled: () => client.invalidateQueries({ queryKey: addressKeys.list() }),
  });
}

/** Takes the whole address, so Undo can add it again. */
export function useDeleteAddress() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (address: Address) => deleteAddress(address.id),
    onSuccess: () => client.invalidateQueries({ queryKey: addressKeys.list() }),
  });
}
