"use client";

import { PlusSignIcon } from "@hugeicons/core-free-icons";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { CheckRow } from "~/components/filter-controls";
import { ReactionButton } from "~/components/reaction-button";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { useHydrated } from "~/hooks/use-hydrated";
import { usePathname, useRouter } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { withReturnTo } from "~/modules/auth/return-to";
import { useErrorText } from "~/modules/auth/use-error-text";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Input } from "~/ui/input";
import { Ripple } from "~/ui/ripple";
import { TOAST_MS } from "~/ui/sonner";

import { isMember, useChangeLists, useCreateList, useLists } from "../queries";
import type { FavoriteList } from "../types";

const MAX_LISTS = 20;

/**
 * The heart on cards and the product page (PRD §4.6). With Favorites only it
 * saves at once; with lists of one's own it opens "Save to list" first. The
 * heart fills (and bursts) once the save is done; a filled one empties.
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
  const router = useRouter();
  const pathname = usePathname();
  const { data: lists, refetch } = useLists();
  const errorText = useErrorText();
  const { mutate, isPending } = useChangeLists(productId);
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);

  const holding = (lists ?? []).filter((l) => l.productIds.includes(productId));
  const nameOf = (list: FavoriteList) =>
    list.isDefault ? t("favorites") : list.name;

  const openSheet = () => {
    setPicked(holding.map((l) => l.id));
    setOpen(true);
  };
  const announce = (list: FavoriteList) =>
    toast.success(t("savedTo", { name: nameOf(list) }), {
      duration: TOAST_MS.action,
      action: { label: t("change"), onClick: openSheet },
    });

  const press = () => {
    if (!isMember()) {
      router.push(withReturnTo("/login", pathname + window.location.search));
      return;
    }
    if (isPending) return;
    if (!lists) {
      // Not loaded, or it failed: ask again, and never fail in silence.
      void refetch().then(({ error }) => {
        if (error) toast.error(errorText(error), { duration: TOAST_MS.error });
      });
      return;
    }
    const favorites = lists[0]!;
    // A filled heart empties at once, from every list (owner, 2026-12-20).
    if (holding.length > 0) {
      mutate({ add: [], remove: holding.map((l) => l.id) });
    } else if (holding.length === 0 && lists.length === 1) {
      mutate(
        { add: [favorites.id], remove: [] },
        { onSuccess: () => announce(favorites) },
      );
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
      <ResponsiveDialog open={open} onOpenChange={setOpen}>
        <ResponsiveDialogContent>
          <ResponsiveDialogHeader title={t("title")} />
          <ResponsiveDialogBody className="gap-0 py-2">
            {lists?.map((list) => (
              <CheckRow
                key={list.id}
                label={nameOf(list)}
                checked={picked.includes(list.id)}
                onChange={(on) =>
                  setPicked((ids) =>
                    on ? [...ids, list.id] : ids.filter((id) => id !== list.id),
                  )
                }
              />
            ))}
            {lists && lists.length < MAX_LISTS && (
              <NewList
                onCreated={(list) => setPicked((ids) => [...ids, list.id])}
              />
            )}
          </ResponsiveDialogBody>
          <ResponsiveDialogFooter>
            <Button disabled={isPending} onClick={done}>
              {t("done")}
            </Button>
          </ResponsiveDialogFooter>
        </ResponsiveDialogContent>
      </ResponsiveDialog>
    </>
  );
}

/** "New list" at the bottom; it turns into a name field. A new list starts
 * ticked. */
function NewList({ onCreated }: { onCreated: (list: FavoriteList) => void }) {
  const t = useT("lists");
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const { mutate, isPending } = useCreateList();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim() || isPending) return;
    mutate(name.trim(), {
      onSuccess: (list) => {
        onCreated(list);
        setName("");
        setNaming(false);
      },
    });
  };
  if (!naming) {
    return (
      <button
        type="button"
        onClick={() => setNaming(true)}
        className="text-link hover:bg-muted focus-visible:ring-ring relative -mx-2 flex min-h-11 items-center gap-2.5 overflow-hidden rounded-lg px-2 text-start text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2 md:min-h-9"
      >
        <Ripple />
        <Icon icon={PlusSignIcon} className="size-5" />
        {t("newList")}
      </button>
    );
  }
  return (
    <form onSubmit={submit} className="flex gap-2 py-1.5">
      <Input
        autoFocus
        aria-label={t("name")}
        placeholder={t("name")}
        maxLength={40}
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <Button
        type="submit"
        variant="secondary"
        disabled={!name.trim() || isPending}
        className="h-11 shrink-0"
      >
        {t("create")}
      </Button>
    </form>
  );
}
