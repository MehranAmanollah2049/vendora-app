import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";

import { api, readCookie } from "~/lib/api-client";
import { PERSONAL } from "~/lib/query-client";
import { useErrorText } from "~/modules/auth/use-error-text";
import { TOAST_MS } from "~/ui/sonner";

import type { FavoriteList, ListItem } from "./types";

export const listKeys = {
  all: ["lists"] as const,
  items: (id: string) => [...listKeys.all, id, "items"] as const,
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

export const sendChange = (productId: string, { add, remove }: Change) => {
  const path = (list: string) => `/lists/${list}/items/${productId}`;
  return Promise.all([
    ...add.map((list) => api.put(path(list))),
    ...remove.map((list) => api.delete(path(list))),
  ]);
};

/** Shows a change on the hearts and ticks before it is sent. */
export const showChange = (
  client: QueryClient,
  productId: string,
  change: Change,
) =>
  client.setQueryData<FavoriteList[]>(
    listKeys.all,
    (lists) => lists && withItem(lists, change, productId),
  );

/** Puts a product into some lists and takes it out of others. The hearts and
 * ticks change at once and come back if it fails. */
export function useChangeLists(productId: string) {
  const client = useQueryClient();
  const errorText = useErrorText();
  return useMutation({
    mutationFn: (change: Change) => sendChange(productId, change),
    onMutate: (change) => {
      const before = client.getQueryData<FavoriteList[]>(listKeys.all);
      showChange(client, productId, change);
      return { before };
    },
    // The photos and the lists' pages come back.
    onSuccess: () => void client.invalidateQueries({ queryKey: listKeys.all }),
    onError: (error, _change, context) => {
      client.setQueryData(listKeys.all, context?.before);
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
    mutationFn: (name: string) => api.post<FavoriteList>("/lists", { name }),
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
      api.patch<{ id: string; name: string }>(`/lists/${id}`, { name }),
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
    mutationFn: (id: string) => api.delete(`/lists/${id}`),
    onSuccess: (_, id) =>
      client.setQueryData<FavoriteList[]>(listKeys.all, (lists = []) =>
        lists.filter((l) => l.id !== id),
      ),
    onError: (error) =>
      toast.error(errorText(error), { duration: TOAST_MS.error }),
  });
}

/** One list's products as cards, newest first (8F). All of them: a list
 * holds 200 at most, so it isn't paged (PRD §14.6). */
export function useListItems(id: string) {
  return useQuery({
    queryKey: listKeys.items(id),
    queryFn: ({ signal }) =>
      api.get<ListItem[]>(`/lists/${id}/items`, { signal }),
    enabled: isMember,
    meta: PERSONAL,
  });
}

/** Takes a product out of `listId` and, with `to`, puts it at the front of
 * that list. Both caches change only once the server agrees. */
export function useMoveItem(listId: string) {
  const client = useQueryClient();
  const errorText = useErrorText();
  return useMutation({
    mutationFn: ({ productId, to }: { productId: string; to?: string }) =>
      to
        ? api.post(`/lists/${listId}/items/${productId}/move`, {
            toListId: to,
          })
        : api.delete(`/lists/${listId}/items/${productId}`),
    onSuccess: (_, { productId, to }) => {
      client.setQueryData<FavoriteList[]>(listKeys.all, (lists = []) =>
        withItem(lists, { add: to ? [to] : [], remove: [listId] }, productId),
      );
      client.setQueryData<ListItem[]>(listKeys.items(listId), (items = []) =>
        items.filter((item) => item.id !== productId),
      );
      // The photos and the target's page come back from the server.
      void client.invalidateQueries({ queryKey: listKeys.all });
    },
    onError: (error) => {
      toast.error(errorText(error), { duration: TOAST_MS.error });
      void client.invalidateQueries({ queryKey: listKeys.all });
    },
  });
}
