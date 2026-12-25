"use client";

import { Switch } from "@base-ui/react/switch";
import {
  Add01Icon,
  ArrowRight01Icon,
  Delete02Icon,
  DragDropVerticalIcon,
  HierarchyIcon,
  MoreHorizontalIcon,
  PencilEdit02Icon,
} from "@hugeicons/core-free-icons";
import { Reorder, useDragControls } from "motion/react";
import { useLocale } from "next-intl";
import { parseAsString, useQueryState } from "nuqs";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { AnimatedNumber } from "~/components/animated-number";
import { Collapse } from "~/components/collapse";
import { EmptyState } from "~/components/empty-state";
import { SwitchTrack } from "~/components/filter-controls";
import { FieldError } from "~/components/field-error";
import { L10nFields, type L10nValue } from "~/components/l10n-field";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { ResponsiveSelect } from "~/components/responsive-select";
import { Swap } from "~/components/swap";
import { useHydrated } from "~/hooks/use-hydrated";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { ApiError } from "~/lib/api-client";
import { formatNumber } from "~/lib/numbers";
import { cn } from "~/lib/utils";
import { TextField } from "~/modules/addresses/components/address-form";
import { useErrorText } from "~/modules/auth/use-error-text";
import { useAdminCategories, useCategoryAction } from "~/modules/admin/queries";
import {
  ATTRIBUTE_TYPES,
  type AdminCategory,
  type AttributeDef,
} from "~/modules/admin/types";
import { translateAll } from "~/modules/seller/queries";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Input } from "~/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "~/ui/popover";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import { TOAST_MS } from "~/ui/sonner";
import { PanelPage } from "~/widgets/account-shell/panel-page";

import { AdminHeading, LoadError, Panel } from "./admin-parts";
import { useConfirm, useUndo } from "./product-parts";

const MAX_DEPTH = 3;
const FLAGS = [
  "isRequired",
  "isFilterable",
  "isVariant",
  "isIdentity",
] as const;
const LISTED = ["select", "multiselect", "color"];
export const MENU_ROW =
  "hover:bg-muted focus-visible:ring-ring relative flex h-11 w-full items-center gap-2.5 rounded-lg px-2.5 text-start text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset md:h-9 md:text-[13px]";

/** "Space Gray" → space_gray, as the seed makes option values and keys. */
export const valueOf = (en: string) =>
  en
    .toLowerCase()
    .replace(/\+/g, "_plus")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");

const nameIn = (text: L10nValue | undefined, locale: Locale) =>
  text?.[locale] || text?.en || "";

type Tree = {
  byId: Map<string, AdminCategory>;
  kids: (parent: string | null) => AdminCategory[];
  path: (c: AdminCategory) => AdminCategory[];
};
const treeOf = (all: AdminCategory[]): Tree => {
  const byId = new Map(all.map((c) => [c.id, c]));
  return {
    byId,
    kids: (parent) => all.filter((c) => c.parentId === parent),
    path: (c) => {
      const up: AdminCategory[] = [];
      for (
        let x: AdminCategory | undefined = c;
        x;
        x = byId.get(x.parentId ?? "")
      )
        up.unshift(x);
      return up;
    },
  };
};

/**
 * Categories (PRD §3.3, §12.8, boards `AdminCategories`,
 * `MobileAdminCategories` and their `…Empty`): the tree sellers pick from,
 * dragged to reorder, and the attribute builder of the picked category:
 * what it inherits (read only) and its own attributes.
 */
export function AdminCategoriesView() {
  const t = useT("admin.categories");
  const query = useAdminCategories();
  const all = query.data ?? [];
  const tree = treeOf(all);
  const [slug, setSlug] = useQueryState("cat", parseAsString.withDefault(""));
  const picked = all.find((c) => c.slug === slug) ?? tree.kids(null)[0];
  const [adding, setAdding] = useState(false);
  const state = query.isError
    ? "error"
    : query.isPending
      ? "loading"
      : all.length
        ? "ready"
        : "empty";
  const add = (
    <Button
      variant="secondary"
      icon={<Icon icon={Add01Icon} size={16} />}
      onClick={() => setAdding(true)}
    >
      {t("add")}
    </Button>
  );

  return (
    <PanelPage
      title={t("title")}
      back="/admin"
      heading={
        <AdminHeading title={t("title")} intro={t("intro")} action={add} />
      }
      action={
        <Button
          variant="icon"
          aria-label={t("add")}
          onClick={() => setAdding(true)}
        >
          <Icon icon={Add01Icon} />
        </Button>
      }
    >
      <Swap id={state}>
        {state === "loading" && <PageSkeleton />}
        {state === "error" && (
          <Panel label={t("title")}>
            <LoadError
              icon={HierarchyIcon}
              onRetry={() => void query.refetch()}
            />
          </Panel>
        )}
        {state === "empty" && (
          <Panel label={t("title")}>
            <EmptyState
              icon={HierarchyIcon}
              title={t("empty")}
              description={t("emptyText")}
              action={add}
            />
          </Panel>
        )}
        {state === "ready" && picked && (
          <div className="grid items-start gap-5 max-md:gap-0 md:mt-5 md:grid-cols-[320px_minmax(0,1fr)]">
            <TreePanel
              tree={tree}
              picked={picked}
              onPick={(c) => void setSlug(c.slug)}
            />
            <div className="flex flex-col gap-5 max-md:gap-0">
              <CategoryPanel key={picked.id} tree={tree} category={picked} />
              <AttributesPanel
                key={`a-${picked.id}`}
                tree={tree}
                category={picked}
              />
            </div>
          </div>
        )}
      </Swap>
      <CategoryDialog
        open={adding}
        onClose={() => setAdding(false)}
        tree={tree}
        parent={picked && picked.productCount === 0 ? picked : undefined}
      />
    </PanelPage>
  );
}

function TreePanel({
  tree,
  picked,
  onPick,
}: {
  tree: Tree;
  picked: AdminCategory;
  onPick: (c: AdminCategory) => void;
}) {
  const t = useT("admin.categories");
  const locale = useLocale() as Locale;
  const [q, setQ] = useState("");
  // The picked category's branch starts open.
  const [open, setOpen] = useState<Set<string>>(
    () => new Set(tree.path(picked).map((c) => c.id)),
  );
  const needle = q.trim().toLowerCase();
  const matches = (c: AdminCategory): boolean =>
    !needle ||
    nameIn(c.name, locale).toLowerCase().includes(needle) ||
    c.name.en.toLowerCase().includes(needle) ||
    tree.kids(c.id).some(matches);
  return (
    <Panel label={t("treeLabel")} className="md:mt-0">
      <div className="border-border border-b p-3">
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("find")}
          aria-label={t("find")}
        />
      </div>
      <div role="tree" aria-label={t("treeLabel")} className="p-2">
        <Level
          parent={null}
          depth={0}
          tree={tree}
          picked={picked}
          onPick={onPick}
          open={open}
          onToggle={(id) =>
            setOpen((s) => {
              const next = new Set(s);
              if (!next.delete(id)) next.add(id);
              return next;
            })
          }
          matches={matches}
          searching={!!needle}
        />
        {needle && !tree.kids(null).some(matches) && (
          <p className="text-muted-foreground px-3 py-6 text-center text-sm">
            {t("noMatch")}
          </p>
        )}
      </div>
    </Panel>
  );
}

/** One level of siblings; drag a row by its grip to reorder them. */
function Level({
  parent,
  depth,
  tree,
  picked,
  onPick,
  open,
  onToggle,
  matches,
  searching,
}: {
  parent: string | null;
  depth: number;
  tree: Tree;
  picked: AdminCategory;
  onPick: (c: AdminCategory) => void;
  open: Set<string>;
  onToggle: (id: string) => void;
  matches: (c: AdminCategory) => boolean;
  searching: boolean;
}) {
  const t = useT("admin.categories");
  const action = useCategoryAction();
  const errorText = useErrorText();
  const undoOf = useUndo();
  const saved = tree.kids(parent).map((c) => c.id);
  const [dragged, setDragged] = useState<string[] | null>(null);
  const ids = dragged ?? saved;
  const save = () => {
    if (!dragged || dragged.join() === saved.join()) return setDragged(null);
    action.mutateAsync({ kind: "reorder", ids: dragged }).then(
      () => {
        setDragged(null);
        toast.success(
          t("reordered"),
          undoOf(() => action.mutateAsync({ kind: "reorder", ids: saved })),
        );
      },
      (e: Error) => {
        setDragged(null);
        toast.error(errorText(e), { duration: TOAST_MS.error });
      },
    );
  };
  return (
    <Reorder.Group
      axis="y"
      values={ids}
      onReorder={setDragged}
      role="group"
      className="flex flex-col"
    >
      {ids.map((id) => {
        const c = tree.byId.get(id);
        if (!c || !matches(c)) return null;
        return (
          <Row
            key={id}
            category={c}
            depth={depth}
            tree={tree}
            picked={picked}
            onPick={onPick}
            open={searching || open.has(id)}
            onToggle={() => onToggle(id)}
            onDrop={save}
            canDrag={!searching}
          >
            <Level
              parent={id}
              depth={depth + 1}
              tree={tree}
              picked={picked}
              onPick={onPick}
              open={open}
              onToggle={onToggle}
              matches={matches}
              searching={searching}
            />
          </Row>
        );
      })}
    </Reorder.Group>
  );
}

function Row({
  category: c,
  depth,
  tree,
  picked,
  onPick,
  open,
  onToggle,
  onDrop,
  canDrag,
  children,
}: {
  category: AdminCategory;
  depth: number;
  tree: Tree;
  picked: AdminCategory;
  onPick: (c: AdminCategory) => void;
  open: boolean;
  onToggle: () => void;
  onDrop: () => void;
  canDrag: boolean;
  children: ReactNode;
}) {
  const t = useT("admin.categories");
  const locale = useLocale() as Locale;
  const controls = useDragControls();
  const folder = tree.kids(c.id).length > 0;
  const name = nameIn(c.name, locale);
  return (
    <Reorder.Item
      value={c.id}
      layout="position"
      dragListener={false}
      dragControls={controls}
      onDragEnd={onDrop}
      role="treeitem"
      aria-expanded={folder ? open : undefined}
      aria-selected={c.id === picked.id}
      className="bg-background relative"
    >
      <div
        style={{ paddingInlineStart: 4 + depth * 20 }}
        className={cn(
          "flex h-11 items-center gap-1 rounded-lg pe-2 transition-colors duration-200 md:h-10",
          c.id === picked.id ? "bg-muted" : "hover:bg-muted/60",
        )}
      >
        <button
          type="button"
          aria-label={t("drag", { name })}
          disabled={!canDrag}
          onPointerDown={(e) => canDrag && controls.start(e)}
          className="text-faint hover:text-foreground grid size-7 shrink-0 cursor-grab touch-none place-items-center rounded-md disabled:cursor-default disabled:opacity-0"
        >
          <Icon icon={DragDropVerticalIcon} size={16} />
        </button>
        {folder ? (
          <button
            type="button"
            onClick={onToggle}
            aria-label={t("open", { name })}
            className="text-muted-foreground hover:text-foreground grid size-7 shrink-0 place-items-center rounded-md"
          >
            <Icon
              icon={ArrowRight01Icon}
              size={16}
              className={cn(
                "transition-transform duration-200 rtl:-scale-x-100",
                open && "rotate-90 rtl:rotate-90",
              )}
            />
          </button>
        ) : (
          <span className="size-7 shrink-0" />
        )}
        <button
          type="button"
          onClick={() => onPick(c)}
          className="flex min-w-0 flex-1 items-center justify-between gap-2 text-start text-sm"
        >
          <span
            className={cn(
              "truncate",
              c.id === picked.id && "font-semibold",
              !c.isActive && "text-faint",
            )}
          >
            {name}
          </span>
          {!folder && (
            <small className="text-faint shrink-0 text-xs">
              <AnimatedNumber value={c.productCount} />
            </small>
          )}
        </button>
      </div>
      <Collapse show={folder && open}>{children}</Collapse>
    </Reorder.Item>
  );
}

function CategoryPanel({
  tree,
  category: c,
}: {
  tree: Tree;
  category: AdminCategory;
}) {
  const t = useT("admin.categories");
  const locale = useLocale() as Locale;
  const action = useCategoryAction();
  const [confirmDialog, confirm] = useConfirm();
  const [editing, setEditing] = useState(false);
  const name = nameIn(c.name, locale);
  const empty = c.productCount === 0 && tree.kids(c.id).length === 0;
  return (
    <Panel
      label={name}
      className="max-md:border-muted max-md:border-t-8 md:mt-0"
    >
      <div className="border-border flex items-start justify-between gap-3 border-b px-4 py-4 md:px-5">
        <div className="min-w-0">
          <h2 className="truncate text-lg font-bold">{name}</h2>
          <p className="text-muted-foreground mt-0.5 text-[13px]">
            {tree
              .path(c)
              .map((x) => nameIn(x.name, locale))
              .join(" › ")}{" "}
            · {t("products", { count: c.productCount })}
          </p>
        </div>
        <span className="flex shrink-0 gap-2">
          <Button
            variant="secondary"
            size="sm"
            icon={<Icon icon={PencilEdit02Icon} size={16} />}
            onClick={() => setEditing(true)}
          >
            {t("edit")}
          </Button>
          {empty && (
            <Button
              variant="icon"
              aria-label={t("delete")}
              onClick={() =>
                confirm({
                  title: t("confirm.deleteTitle", { name }),
                  text: t("confirm.deleteText"),
                  ok: t("delete"),
                  destructive: true,
                  run: () => action.mutateAsync({ kind: "delete", id: c.id }),
                  done: t("deleted"),
                })
              }
            >
              <Icon icon={Delete02Icon} size={18} />
            </Button>
          )}
        </span>
      </div>
      <dl className="grid gap-4 px-4 py-4 md:grid-cols-2 md:px-5">
        <Fact label={t("name")}>{name}</Fact>
        <Fact label={t("link")}>
          <bdi dir="ltr">/categories/{c.slug}</bdi>
        </Fact>
        {!c.isActive && <Fact label={t("status")}>{t("hidden")}</Fact>}
      </dl>
      {confirmDialog}
      <CategoryDialog
        open={editing}
        onClose={() => setEditing(false)}
        tree={tree}
        category={c}
      />
    </Panel>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-muted-foreground text-xs font-medium">{label}</dt>
      <dd className="bg-muted truncate rounded-[10px] px-3 py-2.5 text-sm">
        {children}
      </dd>
    </div>
  );
}

/** New category (under `parent`, which can be changed) or edit one. */
function CategoryDialog({
  open,
  onClose,
  tree,
  category,
  parent,
}: {
  open: boolean;
  onClose: () => void;
  tree: Tree;
  category?: AdminCategory;
  parent?: AdminCategory;
}) {
  const t = useT("admin.categories");
  const locale = useLocale() as Locale;
  const errorText = useErrorText();
  const undoOf = useUndo();
  const action = useCategoryAction();
  const fail = useTranslateFail();
  const blank = { en: "" };
  const start = () => ({
    name: category?.name ?? blank,
    shortName: category?.shortName ?? blank,
    parentId: category ? category.parentId : (parent?.id ?? null),
    isActive: category?.isActive ?? true,
  });
  const [form, setForm] = useState(start);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setForm(start());
  }
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  // A parent has room for one more level and no products of its own.
  const parents = [...tree.byId.values()].filter(
    (c) =>
      tree.path(c).length < MAX_DEPTH &&
      (c.productCount === 0 || tree.kids(c.id).length > 0),
  );
  const save = () => {
    if (busy) return;
    if (form.name.en.trim().length < 2) return setError(t("nameShort"));
    setBusy(true);
    const shortName = form.shortName.en.trim() ? form.shortName : null;
    const run = category
      ? action.mutateAsync({
          kind: "update",
          id: category.id,
          input: { name: form.name, shortName, isActive: form.isActive },
        })
      : action.mutateAsync({
          kind: "create",
          input: {
            name: form.name,
            shortName,
            parentId: form.parentId,
            isActive: form.isActive,
          },
        });
    run.then(
      (made) => {
        setBusy(false);
        onClose();
        toast.success(
          t(category ? "saved" : "created"),
          undoOf(() =>
            category
              ? action.mutateAsync({
                  kind: "update",
                  id: category.id,
                  input: {
                    name: category.name,
                    shortName: category.shortName ?? null,
                    isActive: category.isActive,
                  },
                })
              : action.mutateAsync({
                  kind: "delete",
                  id: (made as { id: string }).id,
                }),
          ),
        );
      },
      (e: Error) => {
        setBusy(false);
        const fields =
          e instanceof ApiError
            ? (e.details?.fields as Record<string, string> | undefined)
            : undefined;
        if (fields?.slug) return setError(t("slugTaken"));
        toast.error(errorText(e), { duration: TOAST_MS.error });
      },
    );
  };
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(o) => !o && !busy && onClose()}
    >
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader
          title={t(category ? "editTitle" : "addTitle")}
        />
        <ResponsiveDialogBody className="gap-5 py-5">
          <L10nFields
            fields={[
              { key: "name", label: t("name"), maxLength: 60, error },
              { key: "shortName", label: t("shortName"), maxLength: 24 },
            ]}
            value={{ name: form.name, shortName: form.shortName }}
            onChange={(key, l, text) => {
              setError(undefined);
              setForm((f) => ({
                ...f,
                [key]: { ...f[key as "name"], [l]: text },
              }));
            }}
            onTranslate={() =>
              translateTo(
                { name: form.name, shortName: form.shortName },
                ["name", "shortName"],
                (next) => setForm((f) => ({ ...f, ...next })),
                fail,
              )
            }
          />
          {!category && (
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold">{t("parent")}</span>
              <ResponsiveSelect
                label={t("parent")}
                value={form.parentId ?? ""}
                onValueChange={(v) =>
                  setForm((f) => ({ ...f, parentId: v || null }))
                }
                options={[
                  { value: "", label: t("topLevel") },
                  ...parents.map((c) => ({
                    value: c.id,
                    label: tree
                      .path(c)
                      .map((x) => nameIn(x.name, locale))
                      .join(" › "),
                  })),
                ]}
              />
            </div>
          )}
          <SwitchField
            label={t("active")}
            text={t("activeText")}
            checked={form.isActive}
            onChange={(isActive) => setForm((f) => ({ ...f, isActive }))}
          />
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter>
          <Button size="lg" loading={busy} onClick={save} className="w-full">
            {t(category ? "save" : "add")}
          </Button>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

/** "Translate all" for some English fields; answers whether it did. */
export async function translateTo<K extends string>(
  form: Record<K, L10nValue>,
  keys: K[],
  set: (next: Partial<Record<K, L10nValue>>) => void,
  fail: (error: unknown) => void,
): Promise<boolean> {
  const fields = Object.fromEntries(
    keys.flatMap((k) => (form[k].en.trim() ? [[k, form[k].en.trim()]] : [])),
  );
  try {
    const out = await translateAll(fields);
    set(
      Object.fromEntries(
        Object.keys(fields).map((k) => [
          k,
          {
            ...form[k as K],
            fa: out.fa[k],
            ar: out.ar[k],
            ckb: out.ckb[k],
          },
        ]),
      ) as Partial<Record<K, L10nValue>>,
    );
    return true;
  } catch (error) {
    fail(error);
    return false;
  }
}

/** "Translation is busy" when Gemini can't, else the error's own text. */
export function useTranslateFail() {
  const tn = useT("seller.new.description");
  const errorText = useErrorText();
  return (error: unknown) =>
    toast.error(
      error instanceof ApiError && error.code === "TRANSLATION_UNAVAILABLE"
        ? tn("busy")
        : errorText(error as Error),
      { duration: TOAST_MS.error },
    );
}

export function SwitchField({
  label,
  text,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  text: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <Switch.Root
      checked={checked}
      aria-disabled={disabled || undefined}
      onCheckedChange={(next) => !disabled && onChange(next)}
      nativeButton
      render={<button type="button" />}
      className={cn(
        "group/row relative flex w-full items-center justify-between gap-4 rounded-lg py-1 text-start outline-none",
        disabled && "cursor-not-allowed opacity-60",
      )}
    >
      <span className="flex min-w-0 flex-col gap-0.5">
        <b className="text-sm font-semibold">{label}</b>
        <small className="text-muted-foreground text-[13px]">{text}</small>
      </span>
      <SwitchTrack />
    </Switch.Root>
  );
}

function AttributesPanel({
  tree,
  category: c,
}: {
  tree: Tree;
  category: AdminCategory;
}) {
  const t = useT("admin.categories");
  const locale = useLocale() as Locale;
  const [editing, setEditing] = useState<AttributeDef | "new" | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const inherited = tree
    .path(c)
    .slice(0, -1)
    .flatMap((p) => p.attributes.map((a) => ({ a, from: p })));
  return (
    <Panel
      label={t("attributes")}
      className="max-md:border-muted max-md:border-t-8 md:mt-0"
    >
      <div className="border-border flex items-start justify-between gap-3 border-b px-4 py-4 md:px-5">
        <div>
          <h2 className="text-lg font-bold">{t("attributes")}</h2>
          <p className="text-muted-foreground mt-0.5 text-[13px]">
            {t("attributesText")}
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          icon={<Icon icon={Add01Icon} size={16} />}
          onClick={() => setEditing("new")}
          className="shrink-0"
        >
          {t("addAttribute")}
        </Button>
      </div>
      {inherited.length > 0 && (
        <ul className="border-border border-b">
          {inherited.map(({ a, from }) => (
            <li
              key={a.key}
              className="border-border flex items-center gap-3 border-t px-4 py-3 first:border-t-0 md:px-5"
            >
              <AttributeTitle attribute={a} className="text-muted-foreground" />
              <small className="text-faint shrink-0 text-xs">
                {t("from", { name: nameIn(from.name, locale) })}
              </small>
            </li>
          ))}
        </ul>
      )}
      {c.attributes.length ? (
        <ul>
          {c.attributes.map((a) => (
            <AttributeRow
              key={a.key}
              category={c}
              attribute={a}
              open={openKey === a.key}
              onToggle={() => setOpenKey(openKey === a.key ? null : a.key)}
              onEdit={() => setEditing(a)}
            />
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={HierarchyIcon}
          title={t("noOwn")}
          description={t("noOwnText")}
        />
      )}
      <AttributeDialog
        category={c}
        taken={[
          ...inherited.map((x) => x.a.key),
          ...c.attributes.map((a) => a.key),
        ]}
        attribute={editing}
        onClose={() => setEditing(null)}
      />
    </Panel>
  );
}

function AttributeTitle({
  attribute: a,
  className,
}: {
  attribute: AttributeDef;
  className?: string;
}) {
  const t = useT("admin.categories");
  const locale = useLocale() as Locale;
  const flags = FLAGS.filter((f) => a[f]).map((f) => t(`flags.${f}.name`));
  return (
    <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-start">
      <b className="truncate text-sm font-semibold">{nameIn(a.name, locale)}</b>
      <small
        className={cn("truncate text-xs", className ?? "text-muted-foreground")}
      >
        {[
          t(`types.${a.type}`),
          nameIn(a.group, locale),
          flags.length ? flags.join(" · ") : t("noFlags"),
        ].join(" · ")}
      </small>
    </span>
  );
}

function AttributeRow({
  category: c,
  attribute: a,
  open,
  onToggle,
  onEdit,
}: {
  category: AdminCategory;
  attribute: AttributeDef;
  open: boolean;
  onToggle: () => void;
  onEdit: () => void;
}) {
  const t = useT("admin.categories");
  const locale = useLocale() as Locale;
  const hydrated = useHydrated();
  const action = useCategoryAction();
  const [confirmDialog, confirm] = useConfirm();
  const [menu, setMenu] = useState(false);
  const name = nameIn(a.name, locale);
  const extra =
    a.type === "number"
      ? [
          a.unit,
          a.min !== undefined && a.max !== undefined
            ? `${formatNumber(a.min, locale)}–${formatNumber(a.max, locale)}`
            : "",
        ]
          .filter(Boolean)
          .join(" · ")
      : a.options
        ? t("options", { count: a.options.length })
        : "";
  return (
    <li className="border-border border-t first:border-t-0">
      <div className="flex items-center gap-2 px-4 py-3 md:px-5">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-center gap-3"
        >
          <AttributeTitle attribute={a} />
          {extra && (
            <small className="text-muted-foreground shrink-0 text-xs">
              {extra}
            </small>
          )}
          <Icon
            icon={ArrowRight01Icon}
            size={16}
            className={cn(
              "text-faint shrink-0 transition-transform duration-200 rtl:-scale-x-100",
              open && "rotate-90 rtl:rotate-90",
            )}
          />
        </button>
        <Popover open={menu} onOpenChange={setMenu}>
          <PopoverTrigger
            render={
              <Button
                variant="icon"
                aria-label={t("menu", { name })}
                disabled={!hydrated}
              />
            }
          >
            <Icon icon={MoreHorizontalIcon} size={18} />
          </PopoverTrigger>
          <PopoverContent align="end" className="w-48 gap-0">
            <button
              type="button"
              className={MENU_ROW}
              onClick={() => {
                setMenu(false);
                onEdit();
              }}
            >
              <Ripple />
              <Icon icon={PencilEdit02Icon} size={18} />
              {t("edit")}
            </button>
            {c.productCount === 0 && (
              <button
                type="button"
                className={cn(MENU_ROW, "text-link")}
                onClick={() => {
                  setMenu(false);
                  confirm({
                    title: t("confirm.deleteTitle", { name }),
                    text: t("confirm.deleteAttrText"),
                    ok: t("delete"),
                    destructive: true,
                    run: () =>
                      action.mutateAsync({
                        kind: "update",
                        id: c.id,
                        input: {
                          attributes: c.attributes.filter(
                            (x) => x.key !== a.key,
                          ),
                        },
                      }),
                    done: t("attrDeleted"),
                    undo: () =>
                      action.mutateAsync({
                        kind: "update",
                        id: c.id,
                        input: { attributes: c.attributes },
                      }),
                  });
                }}
              >
                <Ripple />
                <Icon icon={Delete02Icon} size={18} />
                {t("delete")}
              </button>
            )}
          </PopoverContent>
        </Popover>
      </div>
      <Collapse show={open}>
        <div className="flex flex-col gap-4 px-4 pb-4 md:px-5">
          <dl className="grid gap-3 md:grid-cols-3">
            <Fact label={t("name")}>{name}</Fact>
            <Fact label={t("key")}>
              <bdi dir="ltr" className="font-mono text-[13px]">
                {a.key}
              </bdi>
            </Fact>
            <Fact label={t("type")}>{t(`types.${a.type}`)}</Fact>
          </dl>
          <ul className="flex flex-col gap-1">
            {FLAGS.map((f) => (
              <li
                key={f}
                className="flex items-center justify-between gap-4 py-1"
              >
                <span className="flex flex-col gap-0.5">
                  <b className="text-sm font-semibold">
                    {t(`flags.${f}.name`)}
                  </b>
                  <small className="text-muted-foreground text-[13px]">
                    {t(`flags.${f}.text`)}
                  </small>
                </span>
                <span
                  className={cn(
                    "text-xs font-semibold",
                    a[f] ? "text-foreground" : "text-faint",
                  )}
                >
                  {t(a[f] ? "on" : "off")}
                </span>
              </li>
            ))}
          </ul>
          {a.options && (
            <div className="flex flex-wrap gap-2">
              {a.options.map((o) => (
                <span
                  key={o.value}
                  className="border-border inline-flex h-8 items-center gap-2 rounded-lg border px-2.5 text-[13px]"
                >
                  {o.hex && (
                    <span
                      className="border-border size-4 rounded-full border"
                      style={{ background: o.hex }}
                    />
                  )}
                  {nameIn(o.label, locale)}
                </span>
              ))}
            </div>
          )}
        </div>
      </Collapse>
      {confirmDialog}
    </li>
  );
}

type Draft = Omit<AttributeDef, "min" | "max" | "options"> & {
  min: string;
  max: string;
  options: { value: string; label: L10nValue; hex?: string }[];
};

/** Add an attribute or change one (the whole list goes back to the server). */
function AttributeDialog({
  category: c,
  taken,
  attribute,
  onClose,
}: {
  category: AdminCategory;
  taken: string[];
  attribute: AttributeDef | "new" | null;
  onClose: () => void;
}) {
  const t = useT("admin.categories");
  const locale = useLocale() as Locale;
  const errorText = useErrorText();
  const undoOf = useUndo();
  const action = useCategoryAction();
  const fail = useTranslateFail();
  // The last attribute stays while the dialog closes, so its title and
  // fields don't change on the way out.
  const [kept, setKept] = useState(attribute);
  const current = attribute ?? kept;
  const editing = current && current !== "new" ? current : null;
  const locked = !!editing && c.productCount > 0;
  const start = (): Draft => ({
    key: editing?.key ?? "",
    name: editing?.name ?? { en: "" },
    group: editing?.group ?? { en: "" },
    type: editing?.type ?? "text",
    unit: editing?.unit ?? "",
    min: editing?.min?.toString() ?? "",
    max: editing?.max?.toString() ?? "",
    options: editing?.options ?? [],
    isRequired: editing?.isRequired ?? false,
    isFilterable: editing?.isFilterable ?? false,
    isVariant: editing?.isVariant ?? false,
    isIdentity: editing?.isIdentity ?? false,
    better: editing?.better ?? null,
  });
  const [d, setD] = useState(start);
  if (attribute && attribute !== kept) {
    setKept(attribute);
    setD(start());
  }
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [option, setOption] = useState({ name: "", hex: "#000000" });
  const set = (patch: Partial<Draft>) => {
    setErrors({});
    setD((x) => ({ ...x, ...patch }));
  };
  const listed = LISTED.includes(d.type);
  const key = editing ? d.key : d.key || valueOf(d.name.en);
  const addOption = () => {
    const value = valueOf(option.name);
    if (!value || d.options.some((o) => o.value === value)) return;
    set({
      options: [
        ...d.options,
        {
          value,
          label: { en: option.name.trim() },
          ...(d.type === "color" && { hex: option.hex.toUpperCase() }),
        },
      ],
    });
    setOption({ name: "", hex: option.hex });
  };
  const save = () => {
    if (busy) return;
    const bad: Record<string, string> = {};
    if (!d.name.en.trim()) bad.name = t("required");
    if (!d.group.en.trim()) bad.group = t("required");
    if (!/^[a-z][a-z0-9_]{0,39}$/.test(key)) bad.key = t("keyBad");
    else if (!editing && taken.includes(key)) bad.key = t("keyTaken");
    if (listed && !d.options.length) bad.options = t("optionsNeeded");
    if (Object.keys(bad).length) return setErrors(bad);
    const num = (s: string) => (s.trim() === "" ? undefined : Number(s));
    const def: AttributeDef = {
      key,
      name: d.name,
      group: d.group,
      type: d.type,
      ...(d.type === "number" && {
        unit: d.unit?.trim() || undefined,
        min: num(d.min),
        max: num(d.max),
      }),
      ...(listed && {
        options:
          d.type === "color"
            ? d.options
            : d.options.map(({ hex: _, ...o }) => o),
      }),
      isRequired: d.isRequired,
      isFilterable: d.isFilterable,
      isVariant: (d.type === "select" || d.type === "color") && d.isVariant,
      isIdentity: d.isIdentity,
      better: d.type === "number" || d.type === "select" ? d.better : null,
    };
    const attributes = editing
      ? c.attributes.map((a) => (a.key === editing.key ? def : a))
      : [...c.attributes, def];
    setBusy(true);
    action
      .mutateAsync({ kind: "update", id: c.id, input: { attributes } })
      .then(
        () => {
          setBusy(false);
          onClose();
          toast.success(
            t("attrSaved"),
            undoOf(() =>
              action.mutateAsync({
                kind: "update",
                id: c.id,
                input: { attributes: c.attributes },
              }),
            ),
          );
        },
        (e: Error) => {
          setBusy(false);
          const fields =
            e instanceof ApiError
              ? (e.details?.fields as Record<string, string> | undefined)
              : undefined;
          if (fields?.attributes) return setErrors({ key: fields.attributes });
          toast.error(errorText(e), { duration: TOAST_MS.error });
        },
      );
  };
  return (
    <ResponsiveDialog
      open={!!attribute}
      onOpenChange={(o) => !o && !busy && onClose()}
    >
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader title={t(editing ? "attrEdit" : "attrAdd")} />
        <ResponsiveDialogBody className="gap-5 py-5">
          {locked && (
            <p className="bg-muted text-muted-foreground rounded-lg px-3 py-2 text-[13px]">
              {t("inUse")}
            </p>
          )}
          <L10nFields
            fields={[
              {
                key: "name",
                label: t("name"),
                maxLength: 60,
                error: errors.name,
              },
              {
                key: "group",
                label: t("group"),
                maxLength: 40,
                error: errors.group,
              },
            ]}
            value={{ name: d.name, group: d.group }}
            onChange={(k, l, text) =>
              set({ [k]: { ...d[k as "name"], [l]: text } })
            }
            onTranslate={() =>
              translateTo(
                { name: d.name, group: d.group },
                ["name", "group"],
                set,
                fail,
              )
            }
          />
          <div className="grid gap-4 md:grid-cols-2">
            <TextField
              label={t("key")}
              value={key}
              disabled={!!editing}
              dir="ltr"
              maxLength={40}
              error={errors.key}
              onChange={(e) => set({ key: e.target.value })}
            />
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold">{t("type")}</span>
              <ResponsiveSelect
                label={t("type")}
                value={d.type}
                onValueChange={(type) =>
                  !locked && set({ type: type as AttributeDef["type"] })
                }
                options={ATTRIBUTE_TYPES.map((value) => ({
                  value,
                  label: t(`types.${value}`),
                  disabled: locked && value !== d.type,
                }))}
              />
            </div>
          </div>
          {d.type === "number" && (
            <div className="grid grid-cols-3 gap-3">
              <TextField
                label={t("unit")}
                value={d.unit ?? ""}
                maxLength={12}
                dir="ltr"
                onChange={(e) => set({ unit: e.target.value })}
              />
              <TextField
                label={t("min")}
                value={d.min}
                inputMode="decimal"
                dir="ltr"
                onChange={(e) => set({ min: e.target.value })}
              />
              <TextField
                label={t("max")}
                value={d.max}
                inputMode="decimal"
                dir="ltr"
                onChange={(e) => set({ max: e.target.value })}
              />
            </div>
          )}
          {(d.type === "number" || d.type === "select") && (
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold">{t("better")}</span>
              <ResponsiveSelect
                label={t("better")}
                value={d.better ?? ""}
                onValueChange={(v) =>
                  set({ better: (v || null) as AttributeDef["better"] })
                }
                options={[
                  { value: "", label: t("betterOptions.none") },
                  { value: "higher", label: t("betterOptions.higher") },
                  { value: "lower", label: t("betterOptions.lower") },
                ]}
              />
            </div>
          )}
          {listed && (
            <div className="flex flex-col gap-2">
              <span className="text-sm font-semibold">{t("optionsLabel")}</span>
              <div className="flex flex-wrap gap-2">
                {d.options.map((o) => {
                  const kept =
                    locked &&
                    editing?.options?.some((x) => x.value === o.value);
                  return (
                    <span
                      key={o.value}
                      className="border-border inline-flex h-8 items-center gap-2 rounded-lg border ps-2.5 pe-1 text-[13px]"
                    >
                      {o.hex && (
                        <span
                          className="border-border size-4 rounded-full border"
                          style={{ background: o.hex }}
                        />
                      )}
                      {nameIn(o.label, locale)}
                      <button
                        type="button"
                        aria-label={t("removeOption", { name: o.label.en })}
                        disabled={kept}
                        onClick={() =>
                          set({ options: d.options.filter((x) => x !== o) })
                        }
                        className="text-faint hover:text-foreground grid size-6 place-items-center rounded-md disabled:opacity-30"
                      >
                        <Icon icon={Delete02Icon} size={14} />
                      </button>
                    </span>
                  );
                })}
              </div>
              <div className="flex gap-2">
                <Input
                  value={option.name}
                  placeholder={t(
                    d.type === "color" ? "colorName" : "optionName",
                  )}
                  aria-label={t(
                    d.type === "color" ? "colorName" : "optionName",
                  )}
                  maxLength={40}
                  onChange={(e) =>
                    setOption({ ...option, name: e.target.value })
                  }
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    e.preventDefault();
                    addOption();
                  }}
                />
                {d.type === "color" && (
                  <input
                    type="color"
                    aria-label={t("hex")}
                    value={option.hex}
                    onChange={(e) =>
                      setOption({ ...option, hex: e.target.value })
                    }
                    className="border-border h-10 w-12 shrink-0 cursor-pointer rounded-[10px] border p-1"
                  />
                )}
                <Button
                  variant="secondary"
                  onClick={addOption}
                  icon={<Icon icon={Add01Icon} size={16} />}
                  className="shrink-0"
                >
                  {t("addOption")}
                </Button>
              </div>
              <FieldError id="attr-options-error" message={errors.options} />
            </div>
          )}
          <div className="flex flex-col gap-2">
            {FLAGS.map((f) => (
              <SwitchField
                key={f}
                label={t(`flags.${f}.name`)}
                text={t(`flags.${f}.text`)}
                checked={d[f]}
                disabled={
                  f === "isVariant" &&
                  (locked || (d.type !== "select" && d.type !== "color"))
                }
                onChange={(on) => set({ [f]: on })}
              />
            ))}
          </div>
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter>
          <Button size="lg" loading={busy} onClick={save} className="w-full">
            {t("save")}
          </Button>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

function PageSkeleton() {
  return (
    <div
      aria-hidden
      className="grid items-start gap-5 md:mt-5 md:grid-cols-[320px_minmax(0,1fr)]"
    >
      <div className="border-border flex flex-col gap-2 rounded-2xl border p-3">
        <Skeleton className="h-10 rounded-[10px]" />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} className="h-8 rounded-lg" />
        ))}
      </div>
      <div className="flex flex-col gap-5">
        <Skeleton className="h-40 rounded-2xl" />
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    </div>
  );
}
