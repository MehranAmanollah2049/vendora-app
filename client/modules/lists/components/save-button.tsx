"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { ReactionButton } from "~/components/reaction-button";
import { useHydrated } from "~/hooks/use-hydrated";
import { debounceTaps } from "~/lib/debounce-taps";
import { router } from "~/i18n/router";
import { useT } from "~/i18n/use-t";
import { here, withReturnTo } from "~/modules/auth/return-to";
import { useErrorText } from "~/modules/auth/use-error-text";
import { TOAST_MS } from "~/ui/sonner";

import {
  type Change,
  isMember,
  listKeys,
  sendChange,
  showChange,
  useChangeLists,
  useLists,
} from "../queries";
import type { FavoriteList } from "../types";
import { SaveToList } from "./save-to-list";

// Keyed by product, with the lists holding it as one string ("" for none).
const heartTap = debounceTaps<string>();
const asKey = (ids: string[]) => [...ids].sort().join(" ");
const idsOf = (key: string) => (key ? key.split(" ") : []);
const change = (from: string[], to: string[]): Change => ({
  add: to.filter((id) => !from.includes(id)),
  remove: from.filter((id) => !to.includes(id)),
});
// The lists a quick tap took each product out of, until that is sent.
const emptied = new Map<string, string[]>();

/**
 * The heart on cards and the product page (PRD §4.6). With Favorites only it
 * saves at once; with lists of one's own it opens "Save to list" first. The
 * heart fills (and bursts) on the tap and empties again if the save fails; a
 * filled one empties.
 */
export function SaveButton({
  productId,
  label,
  className,
}: {
  productId: string;
  label: string;
  className?: string;
}) {
  const t = useT("lists");
  const hydrated = useHydrated();
  const client = useQueryClient();
  const { data: lists, refetch } = useLists();
  const errorText = useErrorText();
  const { mutate, isPending } = useChangeLists(productId);
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);

  const holding = (lists ?? []).filter((l) => l.productIds.includes(productId));
  const nameOf = (list: FavoriteList) =>
    list.isDefault ? t("favorites") : list.name;

  // Read when it opens: the toast's "Change" runs after the save, and must
  // tick the lists that hold the product now.
  const openSheet = () => {
    const now = client.getQueryData<FavoriteList[]>(listKeys.all) ?? [];
    setPicked(
      now.filter((l) => l.productIds.includes(productId)).map((l) => l.id),
    );
    setOpen(true);
  };
  const announce = (list: FavoriteList) =>
    toast.success(t("savedTo", { name: nameOf(list) }), {
      duration: TOAST_MS.action,
      action: { label: t("change"), onClick: openSheet },
    });

  // The heart follows every tap; the server gets only what the taps leave.
  const tap = (to: string[]) => {
    const now = holding.map((l) => l.id);
    // An answer on its way would put the old hearts back.
    void client.cancelQueries({ queryKey: listKeys.all });
    showChange(client, productId, change(now, to));
    heartTap(productId, asKey(now), asKey(to), {
      send: (to, from) => sendChange(productId, change(idsOf(from), idsOf(to))),
      done: (_, to, from) => {
        emptied.delete(productId);
        // The photos and the lists' pages come back.
        void client.invalidateQueries({ queryKey: listKeys.all });
        const first = client
          .getQueryData<FavoriteList[]>(listKeys.all)
          ?.find((l) => idsOf(to).includes(l.id));
        if (!from && first) announce(first);
      },
      failed: (error, from) => {
        emptied.delete(productId);
        const shown = (
          client.getQueryData<FavoriteList[]>(listKeys.all) ?? []
        ).filter((l) => l.productIds.includes(productId));
        showChange(
          client,
          productId,
          change(
            shown.map((l) => l.id),
            idsOf(from),
          ),
        );
        toast.error(errorText(error), { duration: TOAST_MS.error });
        // Some of them may have gone through.
        void client.invalidateQueries({ queryKey: listKeys.all });
      },
    });
  };

  const press = () => {
    if (!isMember()) {
      router.push(withReturnTo("/login", here()));
      return;
    }
    if (!lists) {
      // Not loaded, or it failed: ask again, and never fail in silence.
      void refetch().then(({ error }) => {
        if (error) toast.error(errorText(error), { duration: TOAST_MS.error });
      });
      return;
    }
    const was = emptied.get(productId);
    // A filled heart empties at once, from every list (owner, 2026-12-20).
    if (holding.length > 0) {
      const ids = holding.map((l) => l.id);
      emptied.set(productId, ids);
      tap([]);
    } else if (was) {
      // Tapped again before it was sent: back into the lists it was in.
      emptied.delete(productId);
      tap(was);
    } else if (lists.length === 1) {
      tap([lists[0]!.id]);
    } else openSheet();
  };

  const done = () => {
    const before = holding.map((l) => l.id);
    const add = picked.filter((id) => !before.includes(id));
    const remove = before.filter((id) => !picked.includes(id));
    if (add.length + remove.length === 0) return setOpen(false);
    mutate(
      { add, remove },
      {
        onSuccess: () => {
          setOpen(false);
          const first = lists?.find((l) => l.id === add[0]);
          if (first) announce(first);
        },
      },
    );
  };

  return (
    <>
      <ReactionButton
        // Saved from before is just there: only a new save bursts.
        key={String(lists !== undefined)}
        kind="save"
        on={holding.length > 0}
        label={label}
        disabled={!hydrated}
        onClick={press}
        className={className}
      />
      {lists && (
        <SaveToList
          open={open}
          onOpenChange={setOpen}
          lists={lists}
          picked={picked}
          onPick={setPicked}
          saving={isPending}
          onDone={done}
        />
      )}
    </>
  );
}
