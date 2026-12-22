"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { useT } from "~/i18n/use-t";
import { Button } from "~/ui/button";
import { Input } from "~/ui/input";

import { useCreateList, useDeleteList, useRenameList } from "../queries";
import type { FavoriteList } from "../types";

/** What the Lists pages ask for: a new list, a new name, or a delete. */
export type ListDialog =
  | { kind: "new" }
  | { kind: "rename"; list: FavoriteList }
  | { kind: "delete"; list: FavoriteList };

/** The Lists pages' dialogs (8F). `onDeleted` runs after a delete. */
export function ListDialogs({
  dialog,
  onClose,
  onDeleted,
}: {
  dialog: ListDialog | null;
  onClose: () => void;
  onDeleted?: () => void;
}) {
  // The words stay while it closes.
  const [shown, setShown] = useState(dialog);
  if (dialog && dialog !== shown) setShown(dialog);
  return (
    <ResponsiveDialog
      open={dialog !== null}
      onOpenChange={(open) => !open && onClose()}
    >
      <ResponsiveDialogContent>
        {shown?.kind === "delete" ? (
          <DeleteBody
            list={shown.list}
            onDone={() => {
              onClose();
              onDeleted?.();
            }}
          />
        ) : (
          shown && (
            // A fresh field each time it opens.
            <NameBody
              key={JSON.stringify(dialog)}
              list={shown.kind === "rename" ? shown.list : null}
              onDone={onClose}
            />
          )
        )}
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

function NameBody({
  list,
  onDone,
}: {
  list: FavoriteList | null;
  onDone: () => void;
}) {
  const t = useT("account.lists");
  const tl = useT("lists");
  const create = useCreateList();
  const rename = useRenameList();
  const [name, setName] = useState(list?.name ?? "");
  const clean = name.trim();
  const busy = create.isPending || rename.isPending;
  const ready = clean !== "" && clean !== list?.name;
  const send = (event: FormEvent) => {
    event.preventDefault();
    if (!ready || busy) return;
    if (list) {
      rename.mutate(
        { id: list.id, name: clean },
        {
          onSuccess: () => {
            onDone();
            toast.success(t("renamed"));
          },
        },
      );
    } else {
      create.mutate(clean, {
        onSuccess: () => {
          onDone();
          toast.success(t("created", { name: clean }));
        },
      });
    }
  };
  return (
    <form onSubmit={send} className="contents">
      <ResponsiveDialogHeader title={t(list ? "rename" : "new")} />
      <ResponsiveDialogBody>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">{tl("name")}</span>
          <Input
            autoFocus
            maxLength={40}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
      </ResponsiveDialogBody>
      <ResponsiveDialogFooter>
        <Button type="submit" size="lg" disabled={!ready} loading={busy}>
          {t(list ? "save" : "create")}
        </Button>
      </ResponsiveDialogFooter>
    </form>
  );
}

function DeleteBody({
  list,
  onDone,
}: {
  list: FavoriteList;
  onDone: () => void;
}) {
  const t = useT("account.lists");
  const remove = useDeleteList();
  const count = list.productIds.length;
  return (
    <>
      <ResponsiveDialogHeader title={t("deleteTitle", { name: list.name })} />
      <ResponsiveDialogBody>
        <p className="text-muted-foreground text-sm leading-[1.55]">
          {count ? t("deleteText", { count }) : t("deleteEmpty")}
        </p>
      </ResponsiveDialogBody>
      <ResponsiveDialogFooter confirm>
        <Button
          variant="destructive"
          loading={remove.isPending}
          onClick={() =>
            !remove.isPending &&
            remove.mutate(list.id, {
              onSuccess: () => {
                onDone();
                toast.success(t("deleted"));
              },
            })
          }
        >
          {t("delete")}
        </Button>
        <Button variant="secondary" onClick={onDone}>
          {t("keep")}
        </Button>
      </ResponsiveDialogFooter>
    </>
  );
}
