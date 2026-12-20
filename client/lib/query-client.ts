import { QueryClient } from "@tanstack/react-query";

import { ApiError } from "./api-client";

/** `meta` of a query whose answer depends on who is signed in: signing in or
 * out resets it (`switchUser`). */
export const PERSONAL = { personal: true };

export function makeQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // A 4xx answer stays the same: show the error at once. Only a lost
        // connection or a server fault is worth another 3 tries.
        retry: (failures, error) =>
          failures < 3 &&
          !(
            error instanceof ApiError &&
            error.status >= 400 &&
            error.status < 500
          ),
      },
    },
  });
}
