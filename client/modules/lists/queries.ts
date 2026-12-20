import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { api, readCookie } from "~/lib/api-client";
import { PERSONAL } from "~/lib/query-client";
import { withProgress } from "~/lib/progress";
import { useErrorText } from "~/modules/auth/use-error-text";
import { TOAST_MS } from "~/ui/sonner";

import type { FavoriteList } from "./types";

export const listKeys = {
  all: ["lists"] as const,
};

export const isMember = () => readCookie("csrf_token") !== undefined;

/** The signed-in person's lists, Favorites first (PRD §4.6). One call for
 * every heart on the page. */
export function useLists() {
  return useQuery({
    queryKey: listKeys.all,
    queryFn: ({ signal }) => api.get<FavoriteList[]>("/lists", { signal }),
    enabled: isMember,
    meta: PERSONAL,
    // Only this person changes them, and that is written here.
    staleTime: Infinity,
  });
}

const withItem = (lists: FavoriteList[], change: Change, productId: string) =>
  lists.map((list) => {
    const rest = list.productIds.filter((id) => id !== productId);
    if (change.add.includes(list.id)) {
      return { ...list, productIds: [productId, ...rest] };
    }
    if (change.remove.includes(list.id)) return { ...list, productIds: rest };
    return list;
  });

export type Change = { add: string[]; remove: string[] };

/** Puts a product into some lists and takes it out of others. */
export function useChangeLists(productId: string) {
  const client = useQueryClient();
  const errorText = useErrorText();
  return useMutation({
    mutationFn: ({ add, remove }: Change) => {
      const path = (list: string) => `/lists/${list}/items/${productId}`;
      return withProgress(
        Promise.all([
          ...add.map((list) => api.put(path(list))),
          ...remove.map((list) => api.delete(path(list))),
        ]),
      );
    },
    onSuccess: (_, change) =>
      client.setQueryData<FavoriteList[]>(listKeys.all, (lists = []) =>
        withItem(lists, change, productId),
      ),
    onError: (error) => {
      toast.error(errorText(error), { duration: TOAST_MS.error });
      // Some of them may have gone through.
      void client.invalidateQueries({ queryKey: listKeys.all });
    },
  });
}

export function useCreateList() {
  const client = useQueryClient();
  const errorText = useErrorText();
  return useMutation({
    mutationFn: (name: string) =>
      withProgress(api.post<FavoriteList>("/lists", { name })),
    onSuccess: (list) =>
      client.setQueryData<FavoriteList[]>(listKeys.all, (lists = []) => [
        ...lists,
        list,
      ]),
    onError: (error) =>
      toast.error(errorText(error), { duration: TOAST_MS.error }),
  });
}

export function useRenameList() {
  const client = useQueryClient();
  const errorText = useErrorText();
  return useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      withProgress(
        api.patch<{ id: string; name: string }>(`/lists/${id}`, { name }),
      ),
    onSuccess: ({ id, name }) =>
      client.setQueryData<FavoriteList[]>(listKeys.all, (lists = []) =>
        lists.map((l) => (l.id === id ? { ...l, name } : l)),
      ),
    onError: (error) =>
      toast.error(errorText(error), { duration: TOAST_MS.error }),
  });
}

/** Its products go with it. */
export function useDeleteList() {
  const client = useQueryClient();
  const errorText = useErrorText();
  return useMutation({
    mutationFn: (id: string) => withProgress(api.delete(`/lists/${id}`)),
    onSuccess: (_, id) =>
      client.setQueryData<FavoriteList[]>(listKeys.all, (lists = []) =>
        lists.filter((l) => l.id !== id),
      ),
    onError: (error) =>
      toast.error(errorText(error), { duration: TOAST_MS.error }),
  });
}
