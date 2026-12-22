import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { PERSONAL } from "~/lib/query-client";

import { cancelRequest, myRequests, sendRequest } from "./api";
import { requestKeys } from "./keys";

// shortcut: the rate of the demo settings, until the client reads settings.
export const COMMISSION = 0.05;

export function useMyRequests() {
  return useQuery({
    queryKey: requestKeys.mine(),
    queryFn: ({ signal }) => myRequests(signal),
    meta: PERSONAL,
  });
}

/** Sending and cancelling both end with the cards read again. */
function useRequestMutation<T>(mutationFn: (input: T) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => client.invalidateQueries({ queryKey: requestKeys.all }),
  });
}

export const useSendRequest = () => useRequestMutation(sendRequest);
export const useCancelRequest = () => useRequestMutation(cancelRequest);
