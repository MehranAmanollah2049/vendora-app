"use client";

import { Checkbox } from "@base-ui/react/checkbox";
import {
  Cancel01Icon,
  Delete02Icon,
  Folder01Icon,
  MoreHorizontalIcon,
  PencilEdit02Icon,
  PlusSignIcon,
} from "@hugeicons/core-free-icons";
import Image from "next/image";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { CheckBox } from "~/components/filter-controls";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Input } from "~/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "~/ui/popover";
import { Ripple } from "~/ui/ripple";

import { useCreateList, useDeleteList, useRenameList } from "../queries";
import type { FavoriteList } from "../types";
import { HeartIcon } from "~/ui/heart";

const MAX_LISTS = 20;
const ROW = "relative flex min-h-16 items-center gap-3 rounded-xl px-2 py-2";
const MENU_ROW =
  "hover:bg-muted focus-visible:ring-ring relative flex h-10 w-full items-center gap-2.5 overflow-hidden rounded-lg px-2.5 text-start text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset md:h-9 md:text-[13px]";
const EASE = [0.2, 0.8, 0.2, 1] as const;
const TILE =
  "bg-muted grid size-12 shrink-0 place-items-center overflow-hidden rounded-[10px]";

/**
 * "Save to list" (PRD §4.6): every list as a row (photos, name, how many
 * products, a tick), Favorites first; own lists can be renamed or deleted in
 * place; "New list" at the bottom. Nothing is saved before Done.
 */
export function SaveToList({
  open,
  onOpenChange,
  lists,
  picked,
  onPick,
  saving,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lists: FavoriteList[];
  picked: string[];
  onPick: (picked: string[]) => void;
  saving: boolean;
  onDone: () => void;
}) {
  const t = useT("lists");
  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader title={t("title")} />
        <ResponsiveDialogBody className="gap-0 px-3 py-3">
          <AnimatePresence initial={false}>
            {lists.map((list) => (
              <Grow key={list.id}>
                <ListRow
                  key={list.id}
                  list={list}
                  checked={picked.includes(list.id)}
                  onCheck={(on) =>
                    onPick(
                      on
                        ? [...picked, list.id]
                        : picked.filter((id) => id !== list.id),
                    )
                  }
                  onDeleted={() =>
                    onPick(picked.filter((id) => id !== list.id))
                  }
                />
              </Grow>
            ))}
          </AnimatePresence>
          {lists.length < MAX_LISTS && (
            <NewList onCreated={(list) => onPick([...picked, list.id])} />
          )}
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter>
          <Button
            size="lg"
            loading={saving}
            onClick={() => !saving && onDone()}
          >
            {t("done")}
          </Button>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

/** A row that opens its height when it comes and closes it when it goes
 * (a new list, a deleted one), so the rows under it slide. */
function Grow({ children }: { children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={{ height: 0 }}
      animate={{ height: "auto" }}
      exit={{ height: 0 }}
      transition={{ duration: reduce ? 0 : 0.25, ease: EASE }}
      className="shrink-0 overflow-hidden"
    >
      {/* The gap lives inside, so it closes with the row. */}
      <div className="pb-1">{children}</div>
    </motion.div>
  );
}

/** One row's states (the list, renaming, deleting) roll in its place: up
 * into an action, back down out of it. No fade (PRD §14.1). */
function Roll({ mode, children }: { mode: string; children: ReactNode }) {
  const reduce = useReducedMotion();
  const dir = mode === "view" ? -1 : 1;
  return (
    // `clip`, not `hidden`: a field focused while rolling in can't scroll
    // this box and make it jump.
    <div className="relative overflow-clip rounded-xl">
      <AnimatePresence initial={false} mode="popLayout" custom={dir}>
        <motion.div
          key={mode}
          custom={dir}
          variants={{
            from: (d: number) => ({ y: `${d * 100}%` }),
            at: { y: 0 },
            to: (d: number) => ({ y: `${d * -100}%` }),
          }}
          initial="from"
          animate="at"
          exit="to"
          transition={{ duration: reduce ? 0 : 0.28, ease: EASE }}
        >
          {children}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/** Up to 4 product photos in a 2×2 tile; one fills it; none shows an icon. */
function Mosaic({ list }: { list: FavoriteList }) {
  const { previews } = list;
  if (previews.length === 0) {
    return (
      <span aria-hidden className={cn(TILE, "text-faint")}>
        <Icon icon={list.isDefault ? HeartIcon : Folder01Icon} />
      </span>
    );
  }
  const one = previews.length === 1;
  return (
    <span
      aria-hidden
      className={cn(TILE, !one && "grid-cols-2 grid-rows-2 gap-px p-0.5")}
    >
      {previews.map((src) => (
        <span key={src} className="relative size-full">
          <Image
            src={src}
            alt=""
            fill
            sizes={one ? "48px" : "24px"}
            draggable={false}
            className={cn("object-contain", one ? "p-1.5" : "p-0.5")}
          />
        </span>
      ))}
    </span>
  );
}

function Count({ list }: { list: FavoriteList }) {
  const t = useT("lists");
  const count = list.productIds.length;
  return (
    <span className="text-muted-foreground text-xs">
      {count === 0
        ? t("empty")
        : t.rich("count", { count, n: () => <AnimatedNumber value={count} /> })}
    </span>
  );
}

function ListRow({
  list,
  checked,
  onCheck,
  onDeleted,
}: {
  list: FavoriteList;
  checked: boolean;
  onCheck: (on: boolean) => void;
  onDeleted: () => void;
}) {
  const t = useT("lists");
  const [mode, setMode] = useState<"view" | "rename" | "delete">("view");
  const name = list.isDefault ? t("favorites") : list.name;
  return (
    <Roll mode={mode}>
      {mode === "rename" ? (
        <Rename list={list} onClose={() => setMode("view")} />
      ) : mode === "delete" ? (
        <ConfirmDelete
          list={list}
          name={name}
          onClose={() => setMode("view")}
          onDeleted={onDeleted}
        />
      ) : (
        <div
          data-checked={checked || undefined}
          className={cn(
            ROW,
            "group/row hover:bg-muted transition-colors duration-200",
          )}
        >
          {/* The whole row ticks; the ⋯ sits above it. */}
          <Checkbox.Root
            checked={checked}
            onCheckedChange={onCheck}
            nativeButton
            render={<button type="button" />}
            aria-label={name}
            className="focus-visible:ring-ring absolute inset-0 overflow-hidden rounded-xl outline-none focus-visible:ring-2"
          >
            <Ripple />
          </Checkbox.Root>
          <span className="pointer-events-none relative flex min-w-0 flex-1 items-center gap-3">
            <Mosaic list={list} />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="truncate text-sm font-medium">{name}</span>
              <Count list={list} />
            </span>
          </span>
          {!list.isDefault && (
            <RowMenu
              onRename={() => setMode("rename")}
              onDelete={() => setMode("delete")}
            />
          )}
          <CheckBox className="pointer-events-none relative me-1" />
        </div>
      )}
    </Roll>
  );
}

function RowMenu({
  onRename,
  onDelete,
}: {
  onRename: () => void;
  onDelete: () => void;
}) {
  const t = useT("lists");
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
            aria-label={t("menu")}
            className="hover:before:bg-border relative -my-2 shrink-0"
          />
        }
      >
        <Icon icon={MoreHorizontalIcon} size={18} />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label={t("menu")}
        className="w-44 gap-0.5 p-1.5"
      >
        {item(PencilEdit02Icon, t("rename"), onRename)}
        {item(Delete02Icon, t("delete"), onDelete, true)}
      </PopoverContent>
    </Popover>
  );
}

/** A name field with its button, in a row's place. Escape gives up. */
function NameForm({
  initial = "",
  submit,
  busy,
  onCancel,
  lead,
}: {
  initial?: string;
  submit: { label: string; run: (name: string) => void };
  busy: boolean;
  onCancel: () => void;
  lead: ReactNode;
}) {
  const t = useT("lists");
  const [name, setName] = useState(initial);
  const clean = name.trim();
  const field = useRef<HTMLInputElement>(null);
  // Focused without scrolling: it is still rolling in.
  useEffect(() => field.current?.focus({ preventScroll: true }), []);
  const send = (event: FormEvent) => {
    event.preventDefault();
    if (clean && !busy) submit.run(clean);
  };
  return (
    <form onSubmit={send} className={cn(ROW, "bg-muted gap-2")}>
      {lead}
      <Input
        ref={field}
        aria-label={t("name")}
        placeholder={t("name")}
        maxLength={40}
        value={name}
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            // Only the field closes, not the sheet.
            event.stopPropagation();
            onCancel();
          }
        }}
        className="bg-background h-10 flex-1"
      />
      <Button
        type="submit"
        size="sm"
        loading={busy}
        disabled={!clean || clean === initial}
        className="h-10 shrink-0"
      >
        {submit.label}
      </Button>
      <Button
        type="button"
        variant="icon"
        aria-label={t("cancel")}
        onClick={onCancel}
        className="hover:before:bg-border -ms-1 -me-1 shrink-0"
      >
        <Icon icon={Cancel01Icon} size={18} />
      </Button>
    </form>
  );
}

function Rename({
  list,
  onClose,
}: {
  list: FavoriteList;
  onClose: () => void;
}) {
  const t = useT("lists");
  const { mutate, isPending } = useRenameList();
  return (
    <NameForm
      initial={list.name}
      busy={isPending}
      onCancel={onClose}
      lead={<Mosaic list={list} />}
      submit={{
        label: t("save"),
        run: (name) => mutate({ id: list.id, name }, { onSuccess: onClose }),
      }}
    />
  );
}

function ConfirmDelete({
  list,
  name,
  onClose,
  onDeleted,
}: {
  list: FavoriteList;
  name: string;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const t = useT("lists");
  const { mutate, isPending } = useDeleteList();
  return (
    <div className={cn(ROW, "bg-brand-soft pe-3")}>
      {/* In the photos' place, so the row keeps its lines. */}
      <span aria-hidden className={cn(TILE, "bg-background text-link")}>
        <Icon icon={Delete02Icon} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-sm font-medium">
          {t("deleteAsk", { name })}
        </span>
        {list.productIds.length > 0 && (
          <span className="text-muted-foreground text-xs">
            {t("deleteText")}
          </span>
        )}
      </span>
      <Button
        variant="ghost"
        size="sm"
        disabled={isPending}
        onClick={onClose}
        className="hover:bg-background shrink-0 font-semibold"
      >
        {t("keep")}
      </Button>
      <Button
        size="sm"
        loading={isPending}
        onClick={() =>
          !isPending &&
          mutate(list.id, {
            onSuccess: () => {
              onDeleted();
            },
          })
        }
        variant="destructive"
        className="shrink-0"
      >
        {t("delete")}
      </Button>
    </div>
  );
}

/** "New list" at the bottom; it turns into a name field. A new list starts
 * ticked. */
function NewList({ onCreated }: { onCreated: (list: FavoriteList) => void }) {
  const t = useT("lists");
  const [naming, setNaming] = useState(false);
  const { mutate, isPending } = useCreateList();
  const tile = (
    <span
      aria-hidden
      className={cn(
        TILE,
        "text-link border-faint/50 border border-dashed bg-transparent",
      )}
    >
      <Icon icon={PlusSignIcon} />
    </span>
  );
  return (
    <Roll mode={naming ? "name" : "view"}>
      {naming ? (
        <NameForm
          busy={isPending}
          onCancel={() => setNaming(false)}
          lead={tile}
          submit={{
            label: t("create"),
            run: (name) =>
              mutate(name, {
                onSuccess: (list) => {
                  onCreated(list);
                  setNaming(false);
                },
              }),
          }}
        />
      ) : (
        <button
          type="button"
          onClick={() => setNaming(true)}
          className={cn(
            ROW,
            "text-link hover:bg-muted focus-visible:ring-ring w-full overflow-hidden text-start text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2",
          )}
        >
          <Ripple />
          {tile}
          {t("newList")}
        </button>
      )}
    </Roll>
  );
}
