"use client";

import { AnimatePresence } from "motion/react";
import {
  Add01Icon,
  Award01Icon,
  Delete02Icon,
  MoreHorizontalIcon,
  PencilEdit02Icon,
  StarIcon,
  StarOffIcon,
  ViewIcon,
  ViewOffSlashIcon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import { parseAsInteger, parseAsString, useQueryStates } from "nuqs";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { MovingRow } from "~/components/moving";
import { AnimatedNumber } from "~/components/animated-number";
import { EmptyState } from "~/components/empty-state";
import { ImageUpload, type ImageValue } from "~/components/image-upload";
import { L10nFields, type L10nValue } from "~/components/l10n-field";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { StatusBadge } from "~/components/status-badge";
import { Swap } from "~/components/swap";
import { useHydrated } from "~/hooks/use-hydrated";
import { useMediaQuery } from "~/hooks/use-media-query";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { ApiError } from "~/lib/api-client";
import { scrollToTop } from "~/lib/scroll-to-top";
import { cn } from "~/lib/utils";
import { useErrorText } from "~/modules/auth/use-error-text";
import { useAdminBrands, useBrandAction } from "~/modules/admin/queries";
import type { AdminBrand, BrandInput } from "~/modules/admin/types";
import { StoreLogo } from "~/modules/stores/components/store-logo";
import { Button } from "~/ui/button";
import { Icon, type IconSvgElement } from "~/ui/icon";
import { Popover, PopoverContent, PopoverTrigger } from "~/ui/popover";
import { Ripple } from "~/ui/ripple";
import { TOAST_MS } from "~/ui/sonner";
import { Search } from "~/views/account/orders-view";
import { RowsSkeleton } from "~/views/seller/shipments-view";
import { LoadingMore, PanelPager } from "~/widgets/account-shell/panel-pager";
import { PanelPage } from "~/widgets/account-shell/panel-page";

import { AdminHeading, listState, LoadError, Panel } from "./admin-parts";
import {
  MENU_ROW,
  SwitchField,
  translateTo,
  useTranslateFail,
} from "./categories-view";
import { useConfirm, useUndo } from "./product-parts";
import { PANEL_PHONE } from "./suggestions-view";

const params = {
  q: parseAsString.withDefault(""),
  page: parseAsInteger.withDefault(1),
};
const TH = "text-muted-foreground h-11 px-3 text-start text-xs font-medium";
const TD = "border-border h-[72px] border-t px-3 align-middle";
/** The home row holds 16; asking for the last place puts it at the end. */
const LAST = 16;

/** The brand's name in the page's language, English without one. */
function useBrandName() {
  const locale = useLocale() as Locale;
  return (b: AdminBrand) => b.name[locale] || b.name.en;
}

/** A brand's logo tile, initials without one, as a store's. */
const logoOf = (b: AdminBrand) => ({
  name: b.name.en,
  logo: b.logo,
  isPlatform: false,
});

/**
 * Brands (PRD §3.4, §12.8, boards `AdminBrands`, `MobileAdminBrands` and
 * their `…Empty`): every brand sellers can pick, the featured first in their
 * home-row order. A brand shows on the storefront once it has live products.
 */
export function AdminBrandsView() {
  const t = useT("admin.brands");
  const [{ q, page }, setParams] = useQueryStates(params);
  const phone = useMediaQuery(PANEL_PHONE);
  const query = useAdminBrands(q, phone ? null : page, phone !== null);
  const { data, isFetching } = query;
  const meta = data?.pages[0]?.meta;
  const rows = data?.pages.flatMap((p) => p.data) ?? [];
  const panel = useRef<HTMLElement>(null);
  const state = listState({ ...query, count: rows.length });
  const [editing, setEditing] = useState<AdminBrand | "new" | null>(null);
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
            <Button icon={<Icon icon={Add01Icon} size={18} />} onClick={add}>
              {t("add")}
            </Button>
          }
        />
      }
      action={
        <Button variant="icon" aria-label={t("add")} onClick={add}>
          <Icon icon={Add01Icon} />
        </Button>
      }
    >
      <Panel ref={panel} label={t("title")}>
        <div className="border-border flex border-b p-4 md:px-5 md:py-3">
          <Search
            q={q}
            busy={!!q && isFetching}
            label={t("search")}
            onSearch={(next) => void setParams({ q: next || null, page: null })}
            className="max-md:min-w-0 max-md:flex-1"
          />
        </div>
        <Swap id={`${q}-${phone ? "" : page}-${state}`}>
          {state === "loading" && <RowsSkeleton />}
          {state === "error" && (
            <LoadError
              icon={Award01Icon}
              onRetry={() => void query.refetch()}
            />
          )}
          {state === "empty" && (
            <EmptyState
              icon={Award01Icon}
              title={t(q ? "noMatch" : "empty")}
              description={t(q ? "noMatchText" : "emptyText")}
              action={
                q ? undefined : (
                  <Button
                    icon={<Icon icon={Add01Icon} size={18} />}
                    onClick={add}
                  >
                    {t("add")}
                  </Button>
                )
              }
            />
          )}
          {state === "ready" &&
            (phone ? (
              <ul className="flex flex-col">
                <AnimatePresence initial={false}>
                  {rows.map((b) => (
                    <PhoneRow key={b.id} brand={b} onEdit={setEditing} />
                  ))}
                </AnimatePresence>
              </ul>
            ) : (
              <DesktopTable rows={rows} onEdit={setEditing} />
            ))}
        </Swap>
        {state === "ready" && meta && (
          <>
            <PanelPager
              page={meta.page}
              limit={meta.limit}
              total={meta.total}
              onPage={(next) => {
                void setParams({ page: next === 1 ? null : next });
                scrollToTop(panel.current);
              }}
            />
            {phone && (
              <LoadingMore
                more={query.hasNextPage}
                busy={isFetching}
                onMore={() =>
                  void query.fetchNextPage({ cancelRefetch: false })
                }
              />
            )}
          </>
        )}
      </Panel>
      <BrandDialog
        open={editing !== null}
        brand={editing === "new" ? undefined : (editing ?? undefined)}
        onClose={() => setEditing(null)}
      />
    </PanelPage>
  );
}

function useBrandLines() {
  const t = useT("admin.brands");
  const nameOf = useBrandName();
  return {
    name: nameOf,
    featured: (b: AdminBrand) =>
      b.featuredOrder ? t("onHome", { n: b.featuredOrder }) : "—",
    categories: (b: AdminBrand) =>
      b.categories.map((c) => c.name).join(t("comma")) || t("noProducts"),
    status: (b: AdminBrand) => (
      <StatusBadge tone={b.isActive ? "ok" : "off"}>
        {t(b.isActive ? "active" : "hidden")}
      </StatusBadge>
    ),
  };
}

function DesktopTable({
  rows,
  onEdit,
}: {
  rows: AdminBrand[];
  onEdit: (b: AdminBrand) => void;
}) {
  const t = useT("admin.brands");
  const lines = useBrandLines();
  return (
    <table className="w-full table-fixed border-collapse">
      <thead>
        <tr>
          <th scope="col" className={cn(TH, "ps-5")}>
            {t("cols.brand")}
          </th>
          <th scope="col" className={TH}>
            {t("cols.categories")}
          </th>
          <th scope="col" className={cn(TH, "w-[110px] text-end")}>
            {t("cols.products")}
          </th>
          <th scope="col" className={cn(TH, "w-[120px]")}>
            {t("cols.featured")}
          </th>
          <th scope="col" className={cn(TH, "w-[120px]")}>
            {t("cols.status")}
          </th>
          <th scope="col" className={cn(TH, "w-[64px] pe-5")}>
            <span className="sr-only">{t("cols.actions")}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        <AnimatePresence initial={false}>
          {rows.map((b) => (
            <MovingRow as="tr" key={b.id}>
              <td className={cn(TD, "ps-5")}>
                <span className="flex min-w-0 items-center gap-3">
                  <StoreLogo store={logoOf(b)} size={40} />
                  <span className="min-w-0">
                    <b className="block truncate text-sm font-semibold">
                      {lines.name(b)}
                    </b>
                    <small className="text-muted-foreground block truncate text-[13px]">
                      /brands/{b.slug}
                    </small>
                  </span>
                </span>
              </td>
              <td className={cn(TD, "text-muted-foreground truncate text-sm")}>
                {lines.categories(b)}
              </td>
              <td
                className={cn(
                  TD,
                  "text-end text-sm font-semibold tabular-nums",
                )}
              >
                <AnimatedNumber value={b.productCount} />
              </td>
              <td className={cn(TD, "text-sm")}>{lines.featured(b)}</td>
              <td className={TD}>{lines.status(b)}</td>
              <td className={cn(TD, "pe-5 text-end")}>
                <RowMenu brand={b} onEdit={() => onEdit(b)} />
              </td>
            </MovingRow>
          ))}
        </AnimatePresence>
      </tbody>
    </table>
  );
}

/** A phone row: logo, name, categories, the product count and status. */
function PhoneRow({
  brand: b,
  onEdit,
}: {
  brand: AdminBrand;
  onEdit: (b: AdminBrand) => void;
}) {
  const t = useT("admin.brands");
  const lines = useBrandLines();
  return (
    <MovingRow as="li" className="border-border border-t first:border-t-0">
      <div className="flex items-center gap-3 py-3 ps-4 pe-2">
        <StoreLogo store={logoOf(b)} size={40} />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex items-center justify-between gap-3">
            <b className="truncate text-sm font-semibold">{lines.name(b)}</b>
            <span className="text-muted-foreground shrink-0 text-[13px]">
              {t("productCount", { count: b.productCount })}
            </span>
          </span>
          <span className="flex items-center justify-between gap-3">
            <small className="text-muted-foreground truncate text-[13px]">
              {lines.categories(b)}
            </small>
            {lines.status(b)}
          </span>
        </span>
        <RowMenu brand={b} onEdit={() => onEdit(b)} />
      </div>
    </MovingRow>
  );
}

/** Edit first, Delete last (PRD §14.6); each change asks first and has
 * Undo, but Delete, which can't be taken back. */
function RowMenu({
  brand: b,
  onEdit,
}: {
  brand: AdminBrand;
  onEdit: () => void;
}) {
  const t = useT("admin.brands");
  const hydrated = useHydrated();
  const action = useBrandAction();
  const [open, setOpen] = useState(false);
  const [confirmDialog, confirm] = useConfirm();
  const name = useBrandName()(b);
  const label = t("menu", { name });
  const patch = (input: BrandInput) =>
    action.mutateAsync({ kind: "update", id: b.id, input });
  const pick = (go: () => void) => () => {
    setOpen(false);
    go();
  };
  const item = (
    icon: IconSvgElement,
    text: string,
    go: () => void,
    red?: boolean,
  ) => (
    <button
      type="button"
      onClick={pick(go)}
      className={cn(MENU_ROW, red && "text-link")}
    >
      <Ripple />
      <Icon icon={icon} size={18} />
      {text}
    </button>
  );
  const featured = b.featuredOrder !== null;
  const phone = useMediaQuery(PANEL_PHONE) === true;
  const items = (
    <>
      {item(PencilEdit02Icon, t("edit"), onEdit)}
      {item(
        featured ? StarOffIcon : StarIcon,
        t(featured ? "unfeature" : "feature"),
        () =>
          confirm({
            title: t(
              featured ? "confirm.unfeatureTitle" : "confirm.featureTitle",
            ),
            text: t(
              featured ? "confirm.unfeatureText" : "confirm.featureText",
              {
                name,
              },
            ),
            ok: t(featured ? "unfeature" : "feature"),
            run: () => patch({ featuredOrder: featured ? null : LAST }),
            done: t(featured ? "unfeatured" : "featured", { name }),
            undo: () => patch({ featuredOrder: b.featuredOrder }),
          }),
      )}
      {item(
        b.isActive ? ViewOffSlashIcon : ViewIcon,
        t(b.isActive ? "hide" : "show"),
        () =>
          confirm({
            title: t(b.isActive ? "confirm.hideTitle" : "confirm.showTitle"),
            text: t(b.isActive ? "confirm.hideText" : "confirm.showText", {
              name,
            }),
            ok: t(b.isActive ? "hide" : "show"),
            run: () => patch({ isActive: !b.isActive }),
            done: t(b.isActive ? "hiddenDone" : "shown", { name }),
            undo: () => patch({ isActive: b.isActive }),
          }),
      )}
      {item(
        Delete02Icon,
        t("delete"),
        () =>
          confirm({
            title: t("confirm.deleteTitle"),
            text: t(
              b.productCount ? "confirm.deleteUsed" : "confirm.deleteText",
              { name, count: b.productCount },
            ),
            ok: t("delete"),
            destructive: true,
            run: () => action.mutateAsync({ kind: "delete", id: b.id }),
            done: t("deleted", { name }),
          }),
        true,
      )}
    </>
  );
  const trigger = (
    <Button variant="icon" aria-label={label} disabled={!hydrated} />
  );
  return (
    <span className="inline-flex">
      {phone ? (
        // Phones: a bottom sheet, as Seller offers' ⋯ (PRD §14.4).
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
              <ResponsiveDialogHeader title={name} />
              <ResponsiveDialogBody className="gap-0 px-3 pb-5">
                {items}
              </ResponsiveDialogBody>
            </ResponsiveDialogContent>
          </ResponsiveDialog>
        </>
      ) : (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger render={trigger}>
            <Icon icon={MoreHorizontalIcon} size={18} />
          </PopoverTrigger>
          <PopoverContent align="end" aria-label={label} className="w-56 gap-0">
            {items}
          </PopoverContent>
        </Popover>
      )}
      {confirmDialog}
    </span>
  );
}

/** Add or edit a brand: name and description with Translate all, the logo
 * and whether it shows. */
function BrandDialog({
  open,
  brand,
  onClose,
}: {
  open: boolean;
  brand?: AdminBrand;
  onClose: () => void;
}) {
  const t = useT("admin.brands");
  const errorText = useErrorText();
  const undoOf = useUndo();
  const fail = useTranslateFail();
  const action = useBrandAction();
  const start = () => ({
    name: brand?.name ?? { en: "" },
    description: brand?.description ?? { en: "" },
    logo: brand?.logo ? ({ url: brand.logo } as ImageValue) : null,
    isActive: brand?.isActive ?? true,
  });
  const [form, setForm] = useState(start);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setForm(start());
  }
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const save = () => {
    if (busy) return;
    if (!form.name.en.trim()) return setError(t("nameEmpty"));
    setBusy(true);
    const input: BrandInput = {
      name: form.name,
      description: form.description.en.trim() ? form.description : null,
      isActive: form.isActive,
      ...(!form.logo
        ? { logo: null }
        : !form.logo.file && { logo: form.logo.url }),
    };
    const logoFile = form.logo?.file;
    const run = brand
      ? action.mutateAsync({ kind: "update", id: brand.id, input, logoFile })
      : action.mutateAsync({ kind: "create", input, logoFile });
    run.then(
      (made) => {
        setBusy(false);
        onClose();
        toast.success(
          t(brand ? "saved" : "created"),
          undoOf(() =>
            brand
              ? action.mutateAsync({
                  kind: "update",
                  id: brand.id,
                  input: {
                    name: brand.name,
                    description: brand.description,
                    logo: brand.logo,
                    isActive: brand.isActive,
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

  const texts = { name: form.name, description: form.description };
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(o) => !o && !busy && onClose()}
    >
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader title={t(brand ? "editTitle" : "addTitle")} />
        <ResponsiveDialogBody className="gap-5 py-5">
          <L10nFields
            fields={[
              { key: "name", label: t("name"), maxLength: 60, error },
              {
                key: "description",
                label: t("description"),
                maxLength: 1000,
                multiline: true,
              },
            ]}
            value={texts}
            onChange={(key, l, text) => {
              setError(undefined);
              setForm((f) => ({
                ...f,
                [key]: {
                  ...f[key as keyof typeof texts],
                  [l]: text,
                } as L10nValue,
              }));
            }}
            onTranslate={() =>
              translateTo(
                texts,
                ["name", "description"],
                (next) => setForm((f) => ({ ...f, ...next })),
                fail,
              )
            }
          />
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold">{t("logo")}</span>
            <ImageUpload
              value={form.logo}
              onChange={(logo) => setForm((f) => ({ ...f, logo }))}
              label={t("logo")}
            />
          </div>
          <SwitchField
            label={t("active")}
            text={t("activeText")}
            checked={form.isActive}
            onChange={(isActive) => setForm((f) => ({ ...f, isActive }))}
          />
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter>
          <Button size="lg" loading={busy} onClick={save} className="w-full">
            {t(brand ? "save" : "add")}
          </Button>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
