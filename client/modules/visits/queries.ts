import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useEffect } from "react";
import { toast } from "sonner";

import { api, readCookie } from "~/lib/api-client";
import { PERSONAL } from "~/lib/query-client";
import { useErrorText } from "~/modules/auth/use-error-text";
import { TOAST_MS } from "~/ui/sonner";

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

/** Removes one visit (`productId`), or all of them without one. The lists in
 * every language drop it at once. */
export function useRemoveVisits() {
  const client = useQueryClient();
  const errorText = useErrorText();
  return useMutation({
    mutationFn: (productId?: string) =>
      api.delete(productId ? `/visits/${productId}` : "/visits"),
    onSuccess: (_, productId) => {
      client.setQueriesData<Visit[]>({ queryKey: visitKeys.all }, (visits) =>
        productId ? visits?.filter((v) => v.id !== productId) : [],
      );
    },
    onError: (error) => {
      toast.error(errorText(error), { duration: TOAST_MS.error });
      void client.invalidateQueries({ queryKey: visitKeys.all });
    },
  });
}
