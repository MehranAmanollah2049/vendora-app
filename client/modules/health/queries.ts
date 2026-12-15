import { useQuery } from "@tanstack/react-query";

import { api } from "~/lib/api-client";

import type { Health } from "./types";

export const healthKeys = {
  all: ["health"] as const,
};

export function useHealth() {
  return useQuery({
    queryKey: healthKeys.all,
    queryFn: ({ signal }) => api.get<Health>("/health", { signal }),
    retry: false,
  });
}
