"use client";

import {
  Delete02Icon,
  MoreHorizontalIcon,
  PencilEdit02Icon,
  PlusSignIcon,
} from "@hugeicons/core-free-icons";
import { AnimatePresence } from "motion/react";
import Image from "next/image";
import { useState } from "react";

import { EmptyState } from "~/components/empty-state";
import { Moving } from "~/components/moving";
import { Swap } from "~/components/swap";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import {
  ListDialogs,
  type ListDialog,
} from "~/modules/lists/components/list-dialogs";
import { ListCount, useListName } from "~/modules/lists/components/list-name";
import { useLists } from "~/modules/lists/queries";
import type { FavoriteList } from "~/modules/lists/types";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Popover, PopoverContent, PopoverTrigger } from "~/ui/popover";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import { PanelPage } from "~/widgets/account-shell/panel-page";
import { HeartIcon } from "~/ui/heart";

const MAX_LISTS = 20;
const GRID =
  "grid grid-cols-2 gap-3 px-4 pt-3 md:grid-cols-3 md:gap-4 md:px-0 md:pt-5";
const MENU_ROW =
  "hover:bg-muted focus-visible:ring-ring relative flex h-10 w-full items-center gap-2.5 overflow-hidden rounded-lg px-2.5 text-start text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset md:h-9 md:text-[13px]";

/**
 * The Lists page (PRD §12.6, boards `AccountLists`, `MobileAccountLists` and
 * their `…Empty`): a card per list (photos, name, count, ⋯ to rename or
 * delete), Favorites first; "New list" in the title row. Never paged: 20
 * lists at most (PRD §14.6).
 */
export function ListsView() {
  const t = useT("account.lists");
  const ts = useT("shell");
  const query = useLists();
  const lists = query.data;
  const [dialog, setDialog] = useState<ListDialog | null>(null);
  const canAdd = !!lists && lists.length < MAX_LISTS;
  const newList = () => setDialog({ kind: "new" });
  const state = query.isError ? "error" : lists ? "ready" : "loading";

  return (
    <PanelPage
      title={ts("lists")}
      action={
        canAdd && (
          <Button variant="icon" aria-label={t("new")} onClick={newList}>
            <Icon icon={PlusSignIcon} />
          </Button>
        )
      }
      heading={
        <div className="flex min-h-11 items-center justify-between gap-4 max-md:hidden">
          <div>
            <h1 className="text-[26px] font-bold">{ts("lists")}</h1>
            <p className="text-muted-foreground mt-1 text-sm">
              {t("subtitle")}
            </p>
          </div>
          {canAdd && (
            <Button onClick={newList}>
              <Icon icon={PlusSignIcon} size={18} />
              {t("new")}
            </Button>
          )}
        </div>
      }
    >
      <Swap id={state}>
        {state === "loading" && <ListsSkeleton />}
        {state === "error" && (
          <EmptyState
            icon={HeartIcon}
            title={t("loadFailed")}
            action={
              <Button variant="secondary" onClick={() => void query.refetch()}>
                {t("retry")}
              </Button>
            }
          />
        )}
        {state === "ready" && (
          <div className={GRID}>
            <AnimatePresence initial={false} mode="popLayout">
              {lists!.map((list) => (
                <Moving key={list.id} as="div" className="grid">
                  <ListCard
                    list={list}
                    onRename={() => setDialog({ kind: "rename", list })}
                    onDelete={() => setDialog({ kind: "delete", list })}
                  />
                </Moving>
              ))}
            </AnimatePresence>
          </div>
        )}
      </Swap>
      <ListDialogs dialog={dialog} onClose={() => setDialog(null)} />
    </PanelPage>
  );
}

function ListCard({
  list,
  onRename,
  onDelete,
}: {
  list: FavoriteList;
  onRename: () => void;
  onDelete: () => void;
}) {
  const t = useT("account.lists");
  const name = useListName()(list);
  return (
    <div className="border-border bg-background has-focus-visible:border-faint [@media(hover:hover)]:hover:border-faint/60 relative flex flex-col rounded-2xl border transition-[border-color,box-shadow] duration-200 [@media(hover:hover)]:hover:shadow-[0_8px_24px_-12px_rgb(15_16_18/0.18)]">
      <Link
        href={`/account/lists/${list.id}`}
        className="focus-visible:ring-ring relative flex flex-col overflow-hidden rounded-2xl outline-none focus-visible:ring-2"
      >
        <Ripple />
        <Mosaic previews={list.previews} />
        <span className="flex min-h-14 flex-col justify-center gap-[3px] py-2.5 ps-3 pe-10 md:min-h-16 md:py-3.5 md:ps-4 md:pe-13">
          <b className="flex min-w-0 items-center gap-1.5 text-sm font-semibold md:text-[15px]">
            <span className="truncate">{name}</span>
            {list.isDefault && (
              <span className="bg-muted text-badge-text pill-center h-5 flex-none rounded-full px-[7px] text-[11px] font-semibold">
                {t("default")}
              </span>
            )}
          </b>
          <small className="text-muted-foreground text-xs md:text-[13px]">
            <ListCount count={list.productIds.length} />
          </small>
        </span>
      </Link>
      {!list.isDefault && (
        <CardMenu name={name} onRename={onRename} onDelete={onDelete} />
      )}
    </div>
  );
}

/** The newest photos in a 2×2 grid; an empty list says how to fill it. */
function Mosaic({ previews }: { previews: string[] }) {
  const t = useT("account.lists");
  return (
    <span
      aria-hidden
      className="bg-muted relative grid aspect-[16/11] grid-cols-2 grid-rows-2 gap-px"
    >
      {[0, 1, 2, 3].map((i) => (
        <span
          key={i}
          className={cn(
            "relative min-h-0",
            previews[i] ? "bg-background" : "bg-muted/40",
          )}
        >
          {previews[i] && (
            <Image
              src={previews[i]}
              alt=""
              fill
              sizes="(max-width: 767px) 80px, 140px"
              className="object-contain p-2"
            />
          )}
        </span>
      ))}
      {previews.length === 0 && (
        <span className="from-muted/40 to-muted absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-linear-to-b p-3 text-center">
          <span className="bg-background text-brand ring-border grid size-11 place-items-center rounded-[14px] ring-1 ring-inset">
            <Icon icon={HeartIcon} size={20} />
          </span>
          <small className="text-muted-foreground max-w-[180px] text-xs leading-[1.4]">
            {t("emptyHint")}
          </small>
        </span>
      )}
    </span>
  );
}

function CardMenu({
  name,
  onRename,
  onDelete,
}: {
  name: string;
  onRename: () => void;
  onDelete: () => void;
}) {
  const t = useT("account.lists");
  const [open, setOpen] = useState(false);
  const item = (
    icon: typeof PencilEdit02Icon,
    label: string,
    run: () => void,
    danger = false,
  ) => (
    <button
      type="button"
      onClick={() => {
        setOpen(false);
        run();
      }}
      className={cn(MENU_ROW, danger && "text-link")}
    >
      <Ripple />
      <Icon icon={icon} size={18} />
      {label}
    </button>
  );
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            variant="icon"
            aria-label={t("more", { name })}
            className="absolute end-0 bottom-1.5 md:end-1 md:bottom-2.5"
          />
        }
      >
        <Icon icon={MoreHorizontalIcon} size={18} />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-44 gap-0.5 p-1.5">
        {item(PencilEdit02Icon, t("rename"), onRename)}
        {item(Delete02Icon, t("delete"), onDelete, true)}
      </PopoverContent>
    </Popover>
  );
}

function ListsSkeleton() {
  return (
    <div aria-hidden className={GRID}>
      {Array.from({ length: 3 }, (_, i) => (
        <div
          key={i}
          className="border-border flex flex-col overflow-hidden rounded-2xl border"
        >
          <Skeleton className="aspect-[16/11] rounded-none" />
          <span className="flex min-h-14 flex-col justify-center gap-1.5 px-3 md:min-h-16 md:px-4">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-3 w-16" />
          </span>
        </div>
      ))}
    </div>
  );
}
