"use client";

import {
  ArrowDataTransferHorizontalIcon,
  ArrowLeft01Icon,
  Delete02Icon,
  FavouriteIcon,
  PencilEdit02Icon,
} from "@hugeicons/core-free-icons";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import { useState } from "react";
import { toast } from "sonner";

import { AnimatedNumber } from "~/components/animated-number";
import { EmptyState } from "~/components/empty-state";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { Swap } from "~/components/swap";
import { Link, useRouter } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import {
  ListDialogs,
  type ListDialog,
} from "~/modules/lists/components/list-dialogs";
import { ListCount, useListName } from "~/modules/lists/components/list-name";
import { useListItems, useLists, useMoveItem } from "~/modules/lists/queries";
import type { FavoriteList, ListItem } from "~/modules/lists/types";
import { Button, buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "~/ui/tooltip";
import { PanelPage } from "~/widgets/account-shell/panel-page";

const GRID =
  "bg-border mx-4 mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-xl p-px md:mx-0 md:mt-5 md:grid-cols-4 md:rounded-2xl";
const CELL = "bg-background flex min-w-0 flex-col gap-2 p-3 md:p-3.5";
const EASE = [0.2, 0.8, 0.2, 1] as const;

/**
 * One list (PRD §12.6, board `AccountList`): its products in a grid, each
 * with "Move" (to another list) and a trash button; empty cells are white.
 * Own lists can be renamed or deleted here.
 */
export function ListView({ id }: { id: string }) {
  const t = useT("account.lists");
  const ts = useT("shell");
  const router = useRouter();
  const lists = useLists();
  const items = useListItems(id);
  const list = lists.data?.find((l) => l.id === id);
  const name = useListName();
  const [dialog, setDialog] = useState<ListDialog | null>(null);
  const [moving, setMoving] = useState<ListItem | null>(null);
  const title = list ? name(list) : ts("lists");
  const state =
    lists.isError || items.isError
      ? "error"
      : !lists.data || items.isPending
        ? "loading"
        : !list
          ? "gone"
          : items.data?.length
            ? "ready"
            : "empty";
  const rename = () => list && setDialog({ kind: "rename", list });

  return (
    <PanelPage
      title={title}
      back="/account/lists"
      action={
        list &&
        !list.isDefault && (
          <Button variant="icon" aria-label={t("rename")} onClick={rename}>
            <Icon icon={PencilEdit02Icon} />
          </Button>
        )
      }
      heading={
        <div className="flex flex-col gap-2 max-md:hidden">
          <Link
            href="/account/lists"
            className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring -ms-1.5 inline-flex h-8 w-max items-center gap-1.5 rounded-lg ps-1.5 pe-2.5 text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2"
          >
            <Icon icon={ArrowLeft01Icon} size={18} flip />
            {ts("lists")}
          </Link>
          <div className="flex min-h-11 items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-2.5">
              <h1 className="truncate text-[26px] font-bold">{title}</h1>
              {items.data && (
                <span className="bg-muted text-badge-text pill-center h-[22px] flex-none rounded-full px-[9px] text-xs font-semibold">
                  <ListCount count={items.data.length} />
                </span>
              )}
            </div>
            {list && !list.isDefault && (
              <div className="flex items-center gap-2">
                <Button variant="secondary" size="sm" onClick={rename}>
                  <Icon icon={PencilEdit02Icon} size={16} />
                  {t("rename")}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setDialog({ kind: "delete", list })}
                >
                  <Icon icon={Delete02Icon} size={16} />
                  {t("delete")}
                </Button>
              </div>
            )}
          </div>
        </div>
      }
    >
      <Swap id={state}>
        {state === "loading" && <ItemsSkeleton />}
        {state === "error" && (
          <EmptyState
            icon={FavouriteIcon}
            title={t("loadFailed")}
            action={
              <Button
                variant="secondary"
                onClick={() => {
                  void lists.refetch();
                  void items.refetch();
                }}
              >
                {t("retry")}
              </Button>
            }
          />
        )}
        {state === "gone" && (
          <EmptyState
            icon={FavouriteIcon}
            title={t("gone")}
            description={t("goneText")}
            action={
              <Link href="/account/lists" className={buttonVariants()}>
                {t("allLists")}
              </Link>
            }
          />
        )}
        {state === "empty" && (
          <EmptyState
            icon={FavouriteIcon}
            title={t("empty")}
            description={t("emptyText")}
            action={
              <Link href="/products" className={buttonVariants()}>
                {t("browse")}
              </Link>
            }
          />
        )}
        {state === "ready" && list && (
          <Items
            list={list}
            items={items.data!}
            hasOthers={lists.data!.length > 1}
            onMove={setMoving}
          />
        )}
      </Swap>
      {list && (
        <MoveDialog
          list={list}
          lists={lists.data!}
          item={moving}
          onClose={() => setMoving(null)}
        />
      )}
      <ListDialogs
        dialog={dialog}
        onClose={() => setDialog(null)}
        onDeleted={() => router.push("/account/lists")}
      />
    </PanelPage>
  );
}

function Items({
  list,
  items,
  hasOthers,
  onMove,
}: {
  list: FavoriteList;
  items: ListItem[];
  hasOthers: boolean;
  onMove: (item: ListItem) => void;
}) {
  const reduce = useReducedMotion();
  // White cells fill the last row on both grids (2 and 4 columns).
  const fill = (cols: number) => (cols - (items.length % cols)) % cols;
  return (
    <div className={GRID}>
      <AnimatePresence initial={false} mode="popLayout">
        {items.map((item) => (
          <motion.div
            key={item.id}
            layout={!reduce}
            exit={{ scale: 0.85 }}
            transition={{ duration: reduce ? 0 : 0.22, ease: EASE }}
            className={CELL}
          >
            <Item
              list={list}
              item={item}
              hasOthers={hasOthers}
              onMove={() => onMove(item)}
            />
          </motion.div>
        ))}
      </AnimatePresence>
      {Array.from({ length: Math.max(fill(2), fill(4)) }, (_, i) => (
        <span
          key={`fill-${i}`}
          aria-hidden
          className={cn(
            "bg-background",
            i >= fill(2) && "max-md:hidden",
            i >= fill(4) && "md:hidden",
          )}
        />
      ))}
    </div>
  );
}

function Item({
  list,
  item,
  hasOthers,
  onMove,
}: {
  list: FavoriteList;
  item: ListItem;
  hasOthers: boolean;
  onMove: () => void;
}) {
  const t = useT("account.lists");
  const tp = useT("product");
  const listName = useListName()(list);
  const remove = useMoveItem(list.id);
  const href = `/p/${item.id}/${item.slug}`;
  const moveButton = (
    <Button
      variant="secondary"
      size="sm"
      aria-disabled={!hasOthers || undefined}
      onClick={() => hasOthers && onMove()}
      className="h-[34px] min-w-0 flex-1 px-2"
    >
      <Icon icon={ArrowDataTransferHorizontalIcon} size={16} />
      {t("move")}
    </Button>
  );
  return (
    <>
      <Link
        href={href}
        tabIndex={-1}
        aria-hidden
        className="relative aspect-square"
      >
        {item.image && (
          <Image
            src={item.image}
            alt=""
            fill
            sizes="(max-width: 767px) 160px, 220px"
            className="object-contain p-2"
          />
        )}
      </Link>
      <Link
        href={href}
        className="focus-visible:ring-ring line-clamp-2 h-9 rounded-sm text-[13px] leading-[18px] font-medium outline-none focus-visible:ring-2 md:h-10 md:text-sm md:leading-5"
      >
        {item.title}
      </Link>
      <span className="font-price flex h-6 items-baseline gap-1.5">
        {item.stock > 0 ? (
          <>
            <strong className="text-[15px] font-extrabold md:text-base">
              <AnimatedNumber value={item.price} money />
            </strong>
            {item.oldPrice !== null && (
              <s className="text-faint text-xs font-medium">
                <span className="sr-only">{tp("was")}</span>
                <AnimatedNumber value={item.oldPrice} money />
              </s>
            )}
          </>
        ) : (
          <span className="text-muted-foreground font-sans text-xs font-medium">
            {tp("outOfStock")}
          </span>
        )}
      </span>
      <span className="mt-auto flex gap-1.5">
        {hasOthers ? (
          moveButton
        ) : (
          <Tooltip>
            <TooltipTrigger render={moveButton} />
            <TooltipContent>{t("moveNone")}</TooltipContent>
          </Tooltip>
        )}
        <Button
          variant="secondary"
          size="sm"
          aria-label={t("remove", { title: item.title })}
          loading={remove.isPending}
          onClick={() =>
            !remove.isPending &&
            remove.mutate(
              { productId: item.id },
              {
                onSuccess: () =>
                  toast.success(t("removed", { name: listName })),
              },
            )
          }
          className="hover:text-link hover:bg-brand-soft size-[34px] flex-none px-0"
        >
          <Icon icon={Delete02Icon} size={16} />
        </Button>
      </span>
    </>
  );
}

/** "Move to…": the other lists, the first one picked. */
function MoveDialog({
  list,
  lists,
  item,
  onClose,
}: {
  list: FavoriteList;
  lists: FavoriteList[];
  item: ListItem | null;
  onClose: () => void;
}) {
  const t = useT("account.lists");
  const name = useListName();
  const move = useMoveItem(list.id);
  const others = lists.filter((l) => l.id !== list.id);
  const [to, setTo] = useState<string | null>(null);
  // The product stays named while the sheet closes.
  const [shown, setShown] = useState(item);
  if (item && item !== shown) {
    setShown(item);
    setTo(others[0]?.id ?? null);
  }
  const target = others.find((l) => l.id === to);
  return (
    <ResponsiveDialog
      open={item !== null}
      onOpenChange={(open) => !open && onClose()}
    >
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader title={t("moveTitle")} />
        <ResponsiveDialogBody className="gap-1 px-3 py-3">
          <div role="radiogroup" aria-label={t("moveTitle")}>
            {others.map((l) => (
              <button
                key={l.id}
                type="button"
                role="radio"
                aria-checked={l.id === to}
                onClick={() => setTo(l.id)}
                className="hover:bg-muted focus-visible:ring-ring aria-checked:bg-muted relative flex min-h-14 w-full items-center gap-3 overflow-hidden rounded-xl px-3 text-start transition-colors duration-200 outline-none focus-visible:ring-2"
              >
                <Ripple />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate text-sm font-medium">
                    {name(l)}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    <ListCount count={l.productIds.length} />
                  </span>
                </span>
                <span
                  aria-hidden
                  className={cn(
                    "border-border grid size-5 flex-none place-items-center rounded-full border transition-[border-color,border-width] duration-200",
                    l.id === to && "border-foreground border-[6px]",
                  )}
                />
              </button>
            ))}
          </div>
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter>
          <Button
            size="lg"
            disabled={!target}
            loading={move.isPending}
            onClick={() =>
              shown &&
              target &&
              !move.isPending &&
              move.mutate(
                { productId: shown.id, to: target.id },
                {
                  onSuccess: () => {
                    onClose();
                    toast.success(t("moved", { name: name(target) }));
                  },
                },
              )
            }
          >
            {t("move")}
          </Button>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

function ItemsSkeleton() {
  return (
    <div aria-hidden className={GRID}>
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className={cn(CELL, i >= 2 && "max-md:hidden")}>
          <Skeleton className="aspect-square" />
          <span className="flex h-9 flex-col gap-1.5 md:h-10">
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-3.5 w-2/3" />
          </span>
          <Skeleton className="h-5 w-16" />
          <span className="flex gap-1.5">
            <Skeleton className="h-[34px] flex-1" />
            <Skeleton className="size-[34px]" />
          </span>
        </div>
      ))}
    </div>
  );
}
