import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useEffect } from "react";

import { api, readCookie } from "~/lib/api-client";
import { PERSONAL } from "~/lib/query-client";

import type { Visit } from "./types";

export const visitKeys = {
  all: ["visits"] as const,
  list: (locale: string) => [...visitKeys.all, locale] as const,
};

const isMember = () => readCookie("csrf_token") !== undefined;

/** The signed-in person's recent visits, the newest first (at most 20). */
export function useVisits() {
  return useQuery({
    queryKey: visitKeys.list(useLocale()),
    queryFn: ({ signal }) => api.get<Visit[]>("/visits", { signal }),
    enabled: isMember,
    meta: PERSONAL,
  });
}

/** Records that a signed-in person opened a product, then asks for "Recently
 * viewed" again. In the background: when it fails, nothing is said. */
export function useRecordVisit(productId: string) {
  const client = useQueryClient();
  useEffect(() => {
    if (!isMember()) return;
    api.post("/visits", { productId }).then(
      () => client.invalidateQueries({ queryKey: visitKeys.all }),
      () => undefined,
    );
  }, [client, productId]);
}
