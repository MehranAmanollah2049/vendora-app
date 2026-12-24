"use client";

import { Switch } from "@base-ui/react/switch";
import {
  Add01Icon,
  Delete02Icon,
  DragDropVerticalIcon,
  Image01Icon,
  MoreHorizontalIcon,
  PencilEdit02Icon,
} from "@hugeicons/core-free-icons";
import { Reorder, useDragControls } from "motion/react";
import { useLocale } from "next-intl";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyState } from "~/components/empty-state";
import { SwitchTrack } from "~/components/filter-controls";
import { ImageUpload, type ImageValue } from "~/components/image-upload";
import { L10nFields, type L10nValue } from "~/components/l10n-field";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { Swap } from "~/components/swap";
import { useHydrated } from "~/hooks/use-hydrated";
import { useMediaQuery } from "~/hooks/use-media-query";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { ApiError } from "~/lib/api-client";
import { cn } from "~/lib/utils";
import { useErrorText } from "~/modules/auth/use-error-text";
import { useAdminBanners, useBannerAction } from "~/modules/admin/queries";
import {
  BANNER_PLACEMENTS,
  type AdminBanner,
  type BannerPlacement,
} from "~/modules/admin/types";
import { Button } from "~/ui/button";
import { Icon, type IconSvgElement } from "~/ui/icon";
import { Input } from "~/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "~/ui/popover";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import { TOAST_MS } from "~/ui/sonner";
import { Field } from "~/views/seller/sell-product-view";
import { PanelPage } from "~/widgets/account-shell/panel-page";

import { AdminHeading, LoadError, Panel, PanelTabs } from "./admin-parts";
import {
  MENU_ROW,
  SwitchField,
  translateTo,
  useTranslateFail,
} from "./categories-view";
import { useConfirm, useUndo } from "./product-parts";

const placementParser =
  parseAsStringLiteral(BANNER_PLACEMENTS).withDefault("home");
const PANEL_PHONE = "(max-width: 767.98px)";
const OTHER_LOCALES = ["fa", "ar", "ckb"] as const;

/** A banner's title in the page's language, English without one. */
const titleIn = (b: AdminBanner, locale: Locale) =>
  b.title?.[locale]?.trim() || b.title?.en || "";

/** What a banner was, to put it back (Undo of a delete or an edit). */
const inputOf = (b: AdminBanner) => ({
  placement: b.placement,
  image: b.image,
  link: b.link,
  title: b.title,
  isActive: b.isActive,
});

/**
 * Home content (10N, PRD §12.8, boards `AdminHomeContent`,
 * `MobileAdminHomeContent` and their `…Empty`): the home hero slides and
 * the search promo, each a row with its thumbnail, title, an on/off switch
 * and ⋯ (Edit, Delete); drag a row by its grip to set the order.
 */
export function AdminHomeContentView() {
  const t = useT("admin.home");
  const hydrated = useHydrated();
  const [placement, setPlacement] = useQueryState("placement", placementParser);
  const query = useAdminBanners();
  const all = query.data;
  const rows = all?.filter((b) => b.placement === placement) ?? [];
  const [editing, setEditing] = useState<AdminBanner | "new" | null>(null);
  const state = query.isError
    ? "error"
    : !all
      ? "loading"
      : rows.length
        ? "ready"
        : "empty";
  const add = () => setEditing("new");

  return (
    <PanelPage
      title={t("title")}
      back="/admin"
      heading={
        <AdminHeading
          title={t("title")}
          intro={t("intro")}
          action={
            <Button
              icon={<Icon icon={Add01Icon} />}
              disabled={!hydrated}
              onClick={add}
            >
              {t("add")}
            </Button>
          }
        />
      }
      action={
        <Button
          variant="icon"
          aria-label={t("add")}
          disabled={!hydrated}
          onClick={add}
        >
          <Icon icon={Add01Icon} size={20} />
        </Button>
      }
    >
      <Panel label={t("title")}>
        <PanelTabs
          value={placement}
          label={t("placement")}
          tabs={BANNER_PLACEMENTS.map((value) => ({
            value,
            label: t(`placements.${value}`),
            count: all?.filter((b) => b.placement === value).length,
          }))}
          onChange={(next: BannerPlacement) =>
            void setPlacement(next === "home" ? null : next)
          }
        />
        <Swap id={`${placement}-${state}`}>
          {state === "loading" && <BannersSkeleton />}
          {state === "error" && (
            <LoadError
              icon={Image01Icon}
              onRetry={() => void query.refetch()}
            />
          )}
          {state === "empty" && (
            <EmptyState
              icon={Image01Icon}
              title={t("empty")}
              description={t("emptyText")}
              action={
                <Button icon={<Icon icon={Add01Icon} />} onClick={add}>
                  {t("add")}
                </Button>
              }
            />
          )}
          {state === "ready" && (
            <BannerList rows={rows} onEdit={(b) => setEditing(b)} />
          )}
        </Swap>
      </Panel>
      <BannerDialog
        open={editing !== null}
        banner={editing === "new" ? undefined : (editing ?? undefined)}
        placement={placement}
        onClose={() => setEditing(null)}
      />
    </PanelPage>
  );
}

function BannerList({
  rows,
  onEdit,
}: {
  rows: AdminBanner[];
  onEdit: (b: AdminBanner) => void;
}) {
  const t = useT("admin.home");
  const action = useBannerAction();
  const errorText = useErrorText();
  const undoOf = useUndo();
  const saved = rows.map((b) => b.id);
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
      className="flex flex-col"
    >
      {ids.map((id) => {
        const b = rows.find((x) => x.id === id);
        return b ? (
          <BannerRow
            key={id}
            banner={b}
            onDrop={save}
            onEdit={() => onEdit(b)}
          />
        ) : null;
      })}
    </Reorder.Group>
  );
}

function BannerRow({
  banner: b,
  onDrop,
  onEdit,
}: {
  banner: AdminBanner;
  onDrop: () => void;
  onEdit: () => void;
}) {
  const t = useT("admin.home");
  const locale = useLocale() as Locale;
  const controls = useDragControls();
  const action = useBannerAction();
  const errorText = useErrorText();
  const undoOf = useUndo();
  const title = titleIn(b, locale) || t("untitled");
  const toggle = (isActive: boolean) =>
    action.mutateAsync({ kind: "update", id: b.id, input: { isActive } }).then(
      () =>
        toast.success(
          t(isActive ? "shownDone" : "hiddenDone", { title }),
          undoOf(() =>
            action.mutateAsync({
              kind: "update",
              id: b.id,
              input: { isActive: !isActive },
            }),
          ),
        ),
      (e: Error) => toast.error(errorText(e), { duration: TOAST_MS.error }),
    );
  return (
    <Reorder.Item
      value={b.id}
      layout="position"
      dragListener={false}
      dragControls={controls}
      onDragEnd={onDrop}
      className="border-border bg-background relative flex items-center gap-2 border-t py-3 ps-1.5 pe-2 first:border-t-0 md:gap-3 md:ps-3 md:pe-4 md:last:rounded-b-[15px]"
    >
      <button
        type="button"
        aria-label={t("drag", { title })}
        onPointerDown={(e) => controls.start(e)}
        className="text-faint hover:text-foreground grid size-8 shrink-0 cursor-grab touch-none place-items-center rounded-md"
      >
        <Icon icon={DragDropVerticalIcon} size={18} />
      </button>
      <span className="bg-muted relative h-14 w-[92px] shrink-0 overflow-hidden rounded-[10px] md:h-16 md:w-[120px]">
        {/* eslint-disable-next-line @next/next/no-img-element -- an upload of any size */}
        <img
          src={b.image[locale] ?? b.image.en}
          alt=""
          className="size-full object-contain p-1"
        />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <b className="truncate text-sm font-semibold">{title}</b>
        <small
          dir="ltr"
          className="text-muted-foreground truncate text-start text-[13px] max-md:hidden"
        >
          {b.link}
        </small>
      </span>
      <Switch.Root
        checked={b.isActive}
        onCheckedChange={(on) => void toggle(on)}
        aria-label={t("show", { title })}
        nativeButton
        render={<button type="button" />}
        className="group/row flex shrink-0 items-center gap-2 rounded-lg py-1 outline-none"
      >
        <span className="text-muted-foreground w-11 text-end text-[13px] max-md:sr-only">
          {t(b.isActive ? "on" : "off")}
        </span>
        <SwitchTrack />
      </Switch.Root>
      <RowMenu banner={b} title={title} onEdit={onEdit} />
    </Reorder.Item>
  );
}

/** Edit, then Delete (asks first; Undo puts it back). */
function RowMenu({
  banner: b,
  title,
  onEdit,
}: {
  banner: AdminBanner;
  title: string;
  onEdit: () => void;
}) {
  const t = useT("admin.home");
  const hydrated = useHydrated();
  const phone = useMediaQuery(PANEL_PHONE) === true;
  const action = useBannerAction();
  const [open, setOpen] = useState(false);
  const [dialog, confirm] = useConfirm();
  const label = t("menu", { title });
  const item = (
    icon: IconSvgElement,
    text: string,
    go: () => void,
    red?: boolean,
  ) => (
    <button
      type="button"
      onClick={() => {
        setOpen(false);
        go();
      }}
      className={cn(MENU_ROW, red && "text-link")}
    >
      <Ripple />
      <Icon icon={icon} size={18} />
      {text}
    </button>
  );
  const items = (
    <>
      {item(PencilEdit02Icon, t("edit"), onEdit)}
      {item(
        Delete02Icon,
        t("delete"),
        () =>
          confirm({
            title: t("deleteTitle"),
            text: t("deleteText", { title }),
            ok: t("delete"),
            destructive: true,
            run: () => action.mutateAsync({ kind: "delete", id: b.id }),
            done: t("deleted", { title }),
            // Back as a new banner, at the end of its placement.
            undo: () =>
              action.mutateAsync({ kind: "create", input: inputOf(b) }),
          }),
        true,
      )}
    </>
  );
  return (
    <span className="inline-flex shrink-0">
      {phone ? (
        <>
          <Button
            variant="icon"
            aria-label={label}
            disabled={!hydrated}
            onClick={() => setOpen(true)}
          >
            <Icon icon={MoreHorizontalIcon} size={18} />
          </Button>
          <ResponsiveDialog open={open} onOpenChange={setOpen}>
            <ResponsiveDialogContent>
              <ResponsiveDialogHeader title={title} />
              <ResponsiveDialogBody className="gap-0 px-3 pb-5">
                {items}
              </ResponsiveDialogBody>
            </ResponsiveDialogContent>
          </ResponsiveDialog>
        </>
      ) : (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger
            render={
              <Button variant="icon" aria-label={label} disabled={!hydrated} />
            }
          >
            <Icon icon={MoreHorizontalIcon} size={18} />
          </PopoverTrigger>
          <PopoverContent align="end" aria-label={label} className="w-48 gap-0">
            {items}
          </PopoverContent>
        </Popover>
      )}
      {dialog}
    </span>
  );
}

type Images = Partial<Record<Locale, ImageValue | null>>;

/** Add or edit a banner: where it shows, an image per language (English
 * required), the title with Translate all, the link and whether it shows. */
function BannerDialog({
  open,
  banner,
  placement,
  onClose,
}: {
  open: boolean;
  banner?: AdminBanner;
  placement: BannerPlacement;
  onClose: () => void;
}) {
  const t = useT("admin.home");
  const errorText = useErrorText();
  const undoOf = useUndo();
  const fail = useTranslateFail();
  const action = useBannerAction();
  const start = () => ({
    placement: banner?.placement ?? placement,
    images: Object.fromEntries(
      Object.entries(banner?.image ?? {}).map(([l, url]) => [l, { url }]),
    ) as Images,
    title: banner?.title ?? ({ en: "" } as L10nValue),
    link: banner?.link ?? "",
    isActive: banner?.isActive ?? true,
  });
  const [form, setForm] = useState(start);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setForm(start());
  }
  const [tried, setTried] = useState(false);
  const [linkError, setLinkError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const badImage = !form.images.en;
  const badLink = !/^\/(?!\/)\S*$/.test(form.link.trim());

  const save = () => {
    if (busy) return;
    if (badImage || badLink) return setTried(true);
    setBusy(true);
    const image = Object.fromEntries(
      Object.entries(form.images).flatMap(([l, v]) =>
        v && !v.file ? [[l, v.url]] : [],
      ),
    ) as L10nValue;
    const files = Object.fromEntries(
      Object.entries(form.images).flatMap(([l, v]) =>
        v?.file ? [[l, v.file]] : [],
      ),
    );
    const input = {
      placement: form.placement,
      image,
      link: form.link.trim(),
      title: form.title.en.trim() ? form.title : null,
      isActive: form.isActive,
    };
    const run = banner
      ? action.mutateAsync({ kind: "update", id: banner.id, input, files })
      : action.mutateAsync({ kind: "create", input, files });
    run.then(
      (made) => {
        setBusy(false);
        setTried(false);
        onClose();
        toast.success(
          t(banner ? "saved" : "created"),
          undoOf(() =>
            banner
              ? action.mutateAsync({
                  kind: "update",
                  id: banner.id,
                  input: inputOf(banner),
                })
              : action.mutateAsync({
                  kind: "delete",
                  id: (made as AdminBanner).id,
                }),
          ),
        );
      },
      (e: Error) => {
        setBusy(false);
        if (e instanceof ApiError && e.fieldErrors.link) {
          return setLinkError(t("linkError"));
        }
        toast.error(errorText(e), { duration: TOAST_MS.error });
      },
    );
  };

  const setImage = (l: Locale) => (v: ImageValue | null) =>
    setForm((f) => ({ ...f, images: { ...f.images, [l]: v } }));
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(o) => !o && !busy && onClose()}
    >
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader title={t(banner ? "editTitle" : "addTitle")} />
        <ResponsiveDialogBody className="gap-5 py-5">
          <div
            role="group"
            aria-label={t("placement")}
            className="bg-muted grid grid-cols-2 gap-0.5 rounded-[10px] p-[3px]"
          >
            {BANNER_PLACEMENTS.map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={form.placement === value}
                onClick={() => setForm((f) => ({ ...f, placement: value }))}
                className="text-muted-foreground hover:text-foreground aria-pressed:bg-background aria-pressed:text-foreground focus-visible:ring-ring h-[34px] rounded-lg px-3 text-[13px] font-medium transition-[background-color,color,box-shadow] duration-200 outline-none focus-visible:ring-2 aria-pressed:font-semibold aria-pressed:shadow-[0_1px_3px_rgb(15_16_18/0.12)]"
              >
                {t(`placements.${value}`)}
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold">{t("image")}</span>
            <ImageUpload
              value={form.images.en ?? null}
              onChange={setImage("en")}
              label={t("image")}
            />
            {tried && badImage && (
              <small className="text-brand text-[13px]">
                {t("imageError")}
              </small>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold">
              {t("otherImages")}
              <span className="text-muted-foreground ms-1 text-[13px] font-normal">
                {t("optional")}
              </span>
            </span>
            <p className="text-muted-foreground -mt-1 text-[13px]">
              {t("otherImagesText")}
            </p>
            {OTHER_LOCALES.map((l) => (
              <ImageUpload
                key={l}
                value={form.images[l] ?? null}
                onChange={setImage(l)}
                label={t(`locales.${l}`)}
              />
            ))}
          </div>
          <L10nFields
            fields={[{ key: "title", label: t("titleField"), maxLength: 80 }]}
            value={{ title: form.title }}
            onChange={(_key, l, text) =>
              setForm((f) => ({ ...f, title: { ...f.title, [l]: text } }))
            }
            onTranslate={() =>
              translateTo(
                { title: form.title },
                ["title"],
                (next) =>
                  setForm((f) => ({ ...f, title: next.title ?? f.title })),
                fail,
              )
            }
          />
          <Field
            id="banner-link"
            label={t("link")}
            error={linkError ?? (tried && badLink ? t("linkError") : undefined)}
          >
            <Input
              id="banner-link"
              dir="ltr"
              value={form.link}
              maxLength={300}
              placeholder="/deals"
              aria-invalid={tried && badLink}
              onChange={(e) => {
                setLinkError(undefined);
                setForm((f) => ({ ...f, link: e.target.value }));
              }}
            />
          </Field>
          <SwitchField
            label={t("active")}
            text={t("activeText")}
            checked={form.isActive}
            onChange={(isActive) => setForm((f) => ({ ...f, isActive }))}
          />
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter>
          <Button size="lg" loading={busy} onClick={save} className="w-full">
            {t(banner ? "save" : "add")}
          </Button>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

function BannersSkeleton() {
  return (
    <ul aria-hidden className="flex flex-col">
      {[0, 1, 2].map((i) => (
        <li
          key={i}
          className="border-border flex items-center gap-3 border-t py-3 ps-3 pe-4 first:border-t-0"
        >
          <Skeleton className="size-6 rounded-md" />
          <Skeleton className="h-14 w-[92px] rounded-[10px] md:h-16 md:w-[120px]" />
          <span className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="h-3 w-1/4" />
          </span>
          <Skeleton className="h-6 w-11 rounded-full" />
          <Skeleton className="size-9 rounded-[10px]" />
        </li>
      ))}
    </ul>
  );
}
