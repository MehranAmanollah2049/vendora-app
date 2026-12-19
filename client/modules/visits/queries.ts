import { useQuery } from "@tanstack/react-query";
import { useLocale } from "next-intl";

import { api, readCookie } from "~/lib/api-client";

import type { Visit } from "./types";

export const visitKeys = {
  all: ["visits"] as const,
  list: (locale: string) => [...visitKeys.all, locale] as const,
};

/** The signed-in person's recent visits, the newest first (at most 20). */
export function useVisits() {
  return useQuery({
    queryKey: visitKeys.list(useLocale()),
    queryFn: ({ signal }) => api.get<Visit[]>("/visits", { signal }),
    enabled: () => readCookie("csrf_token") !== undefined,
  });
}
