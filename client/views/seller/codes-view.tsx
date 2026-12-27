"use client";

import { AnimatePresence } from "motion/react";
import { Switch } from "@base-ui/react/switch";
import {
  Add01Icon,
  ArrowDown01Icon,
  Cancel01Icon,
  Delete02Icon,
  DiscountTag01Icon,
  InformationCircleIcon,
  MagicWand01Icon,
  MegaphoneIcon,
  MoreHorizontalIcon,
  PauseIcon,
  PencilEdit02Icon,
  PlayIcon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import { parseAsInteger, useQueryStates } from "nuqs";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { MovingRow } from "~/components/moving";
import { DateField } from "~/components/date-field";
import { EmptyState } from "~/components/empty-state";
import { LoadingNumber } from "~/components/loading-number";
import { SwitchTrack } from "~/components/filter-controls";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { StatusBadge, type StatusTone } from "~/components/status-badge";
import { Swap } from "~/components/swap";
import { useHydrated } from "~/hooks/use-hydrated";
import { PHONE_QUERY, useMediaQuery } from "~/hooks/use-media-query";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { ApiError } from "~/lib/api-client";
import { formatDayMonth } from "~/lib/dates";
import { formatMoney } from "~/lib/money";
import { formatNumber } from "~/lib/numbers";
import { scrollToTop } from "~/lib/scroll-to-top";
import { cn } from "~/lib/utils";
import { useErrorText } from "~/modules/auth/use-error-text";
import {
  useCodeAction,
  useCodeAudience,
  useCodeScope,
  useSellerCodes,
  useSellerSummary,
} from "~/modules/seller/queries";
import { useSellerScope } from "~/modules/seller/scope";
import type {
  CodesMeta,
  CodeStatus,
  ScopeItem,
  SellerCode,
} from "~/modules/seller/types";
import { Button } from "~/ui/button";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "~/ui/command";
import { Icon } from "~/ui/icon";
import { Input } from "~/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "~/ui/popover";
import { Ripple } from "~/ui/ripple";
import { selectTriggerClass } from "~/ui/select";
import { Skeleton } from "~/ui/skeleton";
import { TOAST_MS } from "~/ui/sonner";
import { LoadingMore, PanelPager } from "~/widgets/account-shell/panel-pager";
import { PanelPage } from "~/widgets/account-shell/panel-page";

import {
  endOfDay,
  formOf,
  inputOf,
  makeCode,
  problems,
  startOfDay,
  type CodeForm,
} from "./code-form";
import { Field, MoneyInput } from "./sell-product-view";

const params = { page: parseAsInteger.withDefault(1) };
/** The panel's own breakpoint, as the other seller pages. */
const PANEL_PHONE = "(max-width: 767.98px)";
const TH = "text-muted-foreground h-11 px-3 text-start text-xs font-medium";
const TD = "border-border h-[72px] border-t px-3 align-middle";
const MENU_ROW =
  "hover:bg-muted focus-visible:ring-ring relative flex h-11 w-full items-center gap-2.5 rounded-lg px-2.5 text-start text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset md:h-9 md:text-[13px]";
const TONE: Record<CodeStatus, StatusTone> = {
  active: "ok",
  scheduled: "wait",
  paused: "off",
  expired: "off",
  used_up: "off",
};

/** The admin's platform codes (10L) are this page in the `vendora` scope:
 * `admin.codes` rewords the lines about who pays and who hears of it. */
function useCodesT() {
  const t = useT("seller.codes");
  const platform = useT("admin.codes");
  if (useSellerScope() !== "vendora") return t;
  return Object.assign(
    (key: string, values?: Parameters<typeof t>[1]) =>
      platform.has(key) ? platform(key, values) : t(key, values),
    t,
  ) as typeof t;
}

type Dialog =
  | { kind: "form"; code: SellerCode | null }
  | { kind: "announce" | "delete"; code: SellerCode };

/**
 * Discount codes (PRD §4.14, §12.7, boards `SellerCodes`,
 * `MobileSellerCodes` and their `…Empty`): the store's codes in a table on
 * desktop and rows on phones, the form in a dialog, and the ⋯ menu with
 * Edit, Pause, Announce to buyers and Delete.
 */
export function SellerCodesView() {
  const t = useCodesT();
  const [{ page }, setParams] = useQueryStates(params);
  const phone = useMediaQuery(PANEL_PHONE);
  const query = useSellerCodes(phone ? null : page, phone !== null);
  const codes = query.data?.pages.flatMap((p) => p.data) ?? [];
  const meta = query.data?.pages[0]?.meta;
  const state = query.isError
    ? "error"
    : query.isPending
      ? "loading"
      : codes.length
        ? "ready"
        : "empty";
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [menu, setMenu] = useState<SellerCode | null>(null);
  const panel = useRef<HTMLElement>(null);
  const hydrated = useHydrated();
  const platform = useSellerScope() === "vendora";
  const newCode = () => setDialog({ kind: "form", code: null });
  const actions: RowActions = {
    onEdit: (code) => setDialog({ kind: "form", code }),
    onAnnounce: (code) => setDialog({ kind: "announce", code }),
    onDelete: (code) => setDialog({ kind: "delete", code }),
  };

  return (
    <PanelPage
      title={t("title")}
      back={platform ? "/admin" : "/seller"}
      heading={
        <div className="flex items-start justify-between gap-4 max-md:hidden">
          <div>
            <h1 className="text-[26px] font-bold">{t("title")}</h1>
            <p className="text-muted-foreground mt-1 text-sm">{t("intro")}</p>
          </div>
          <Button
            icon={<Icon icon={Add01Icon} />}
            disabled={!hydrated}
            onClick={newCode}
          >
            {t("new")}
          </Button>
        </div>
      }
      action={
        <Button
          variant="icon"
          aria-label={t("new")}
          disabled={!hydrated}
          onClick={newCode}
        >
          <Icon icon={Add01Icon} />
        </Button>
      }
    >
      {platform && <Stats stats={meta?.stats} />}
      <section
        ref={panel}
        aria-label={t("title")}
        className="bg-background md:border-border max-md:border-muted md:mt-5 md:rounded-2xl md:border"
      >
        <Swap id={`${phone ? "" : page}-${state}`}>
          {state === "loading" && <CodesSkeleton />}
          {state === "error" && (
            <EmptyState
              size="sm"
              icon={DiscountTag01Icon}
              title={t("loadFailed")}
              action={
                <Button
                  variant="secondary"
                  onClick={() => void query.refetch()}
                >
                  {t("retry")}
                </Button>
              }
            />
          )}
          {state === "empty" && (
            <EmptyState
              icon={DiscountTag01Icon}
              title={t("emptyTitle")}
              description={t("emptyText")}
              action={<Button onClick={newCode}>{t("new")}</Button>}
            />
          )}
          {state === "ready" &&
            (phone ? (
              <ul>
                <AnimatePresence initial={false}>
                  {codes.map((c) => (
                    <PhoneRow key={c.id} code={c} onMenu={setMenu} />
                  ))}
                </AnimatePresence>
              </ul>
            ) : (
              <CodesTable codes={codes} {...actions} />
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
                busy={query.isFetching}
                onMore={() =>
                  void query.fetchNextPage({ cancelRefetch: false })
                }
              />
            )}
          </>
        )}
      </section>
      <PhoneMenu code={menu} onClose={() => setMenu(null)} {...actions} />
      <CodeDialog
        code={dialog?.kind === "form" ? dialog : null}
        onClose={() => setDialog(null)}
      />
      <AnnounceDialog
        code={dialog?.kind === "announce" ? dialog.code : null}
        onClose={() => setDialog(null)}
      />
      <DeleteDialog
        code={dialog?.kind === "delete" ? dialog.code : null}
        onClose={() => setDialog(null)}
      />
    </PanelPage>
  );
}

/** The platform codes' usage over the table (board `AdminCodes`). */
function Stats({ stats }: { stats: CodesMeta["stats"] | undefined }) {
  const t = useT("admin.codes.stats");
  return (
    <div className="max-md:border-muted grid grid-cols-3 gap-3 px-4 pt-4 pb-4 max-md:border-b-8 md:mt-5 md:gap-4 md:p-0">
      {(["redemptions", "given", "active"] as const).map((key) => (
        <div
          key={key}
          className="border-border bg-background flex min-w-0 flex-col gap-1.5 rounded-2xl border p-3.5 md:px-[18px] md:py-4"
        >
          <span className="text-muted-foreground truncate text-xs font-medium md:text-[13px]">
            {t(key)}
          </span>
          <strong className="text-[17px] leading-tight font-extrabold whitespace-nowrap md:text-[22px]">
            <LoadingNumber value={stats?.[key]} money={key === "given"} />
          </strong>
        </div>
      ))}
    </div>
  );
}

type RowActions = {
  onEdit: (code: SellerCode) => void;
  onAnnounce: (code: SellerCode) => void;
  onDelete: (code: SellerCode) => void;
};

/** "10% off · up to $30", "$25 off". */
function useOffText() {
  const t = useCodesT();
  const locale = useLocale() as Locale;
  const money = (cents: number) =>
    formatMoney(cents, locale, { minimumFractionDigits: cents % 100 ? 2 : 0 });
  return {
    money,
    off: (c: SellerCode) =>
      c.type === "percent"
        ? c.maxDiscount
          ? t("percentUpTo", { value: c.value, max: money(c.maxDiscount) })
          : t("percentOff", { value: c.value })
        : t("fixedOff", { amount: money(c.value) }),
    min: (c: SellerCode) =>
      c.minSubtotal
        ? t("ordersOver", { min: money(c.minSubtotal) })
        : t("anyOrder"),
  };
}

function useRowText() {
  const t = useCodesT();
  const locale = useLocale() as Locale;
  const day = (iso: string) => formatDayMonth(iso, locale);
  return {
    period: (c: SellerCode) =>
      c.endsAt
        ? `${day(c.startsAt)} – ${day(c.endsAt)}`
        : t("from", { date: day(c.startsAt) }),
    used: (c: SellerCode) =>
      c.totalLimit
        ? `${formatNumber(c.usedCount, locale)} / ${formatNumber(c.totalLimit, locale)}`
        : formatNumber(c.usedCount, locale),
    scope: (c: SellerCode) => {
      const names = [...c.scope.categories, ...c.scope.brands].map(
        (s) => s.name,
      );
      return names.length
        ? t("only", { names: names.join(locale === "en" ? ", " : "، ") })
        : t("allProducts");
    },
    announced: ({ announcement: a, status }: SellerCode) =>
      a &&
      (status === "scheduled"
        ? t("announces", { date: day(a.at) })
        : t("announced", { date: day(a.at), count: a.count ?? 0 })),
  };
}

function Announced({ code }: { code: SellerCode }) {
  const text = useRowText().announced(code);
  if (!text) return null;
  return (
    <small className="text-muted-foreground mt-1 flex items-center gap-1 text-xs whitespace-nowrap">
      <Icon icon={MegaphoneIcon} size={14} className="flex-none" />
      {text}
    </small>
  );
}

function CodeStatusBadge({ code }: { code: SellerCode }) {
  const t = useT("seller.codes.status");
  return <StatusBadge tone={TONE[code.status]}>{t(code.status)}</StatusBadge>;
}

/** The code itself, in the price face: it is what buyers type. */
const CodeText = ({ code }: { code: string }) => (
  <b dir="ltr" className="font-price text-sm font-bold tracking-[0.04em]">
    {code}
  </b>
);

function CodesTable({
  codes,
  ...actions
}: { codes: SellerCode[] } & RowActions) {
  const t = useCodesT();
  const { off, min, money } = useOffText();
  const text = useRowText();
  const platform = useSellerScope() === "vendora";
  return (
    <table className="w-full table-fixed border-collapse">
      <thead>
        <tr>
          <th scope="col" className={cn(TH, "ps-5")}>
            {t("cols.code")}
          </th>
          <th scope="col" className={TH}>
            {t("cols.discount")}
          </th>
          <th scope="col" className={TH}>
            {t("cols.dates")}
          </th>
          <th scope="col" className={cn(TH, "w-[150px]")}>
            {t("cols.used")}
          </th>
          <th scope="col" className={cn(TH, "w-[200px]")}>
            {t("cols.status")}
          </th>
          <th scope="col" className={cn(TH, "w-[64px] pe-5")}>
            <span className="sr-only">{t("cols.actions")}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        <AnimatePresence initial={false}>
          {codes.map((c) => (
            <MovingRow as="tr" key={c.id}>
              <td className={cn(TD, "ps-5")}>
                <span className="flex min-w-0 flex-col gap-[3px]">
                  <CodeText code={c.code} />
                  <small className="text-muted-foreground truncate text-xs">
                    {text.scope(c)}
                  </small>
                </span>
              </td>
              <td className={TD}>
                <span className="flex min-w-0 flex-col gap-[3px]">
                  <span className="truncate text-sm font-medium">{off(c)}</span>
                  <small className="text-muted-foreground truncate text-xs">
                    {min(c)}
                  </small>
                </span>
              </td>
              <td className={cn(TD, "text-sm")}>{text.period(c)}</td>
              <td className={TD}>
                <span className="flex flex-col gap-1.5">
                  <span className="flex items-baseline gap-1.5 whitespace-nowrap">
                    <b className="text-sm font-bold">{text.used(c)}</b>
                    {platform && (
                      <small className="text-muted-foreground truncate text-xs">
                        · {t("given", { amount: money(c.given) })}
                      </small>
                    )}
                  </span>
                  {c.totalLimit ? (
                    <span className="bg-border block h-1 w-full max-w-[110px] overflow-hidden rounded-full">
                      <span
                        className="bg-foreground block h-full rounded-full"
                        style={{
                          width: `${Math.min(100, (c.usedCount / c.totalLimit) * 100)}%`,
                        }}
                      />
                    </span>
                  ) : (
                    <small className="text-muted-foreground text-xs">
                      {t("noLimit")}
                    </small>
                  )}
                </span>
              </td>
              <td className={TD}>
                <CodeStatusBadge code={c} />
                <Announced code={c} />
              </td>
              <td className={cn(TD, "pe-5 text-end")}>
                <RowMenu code={c} {...actions} />
              </td>
            </MovingRow>
          ))}
        </AnimatePresence>
      </tbody>
    </table>
  );
}

function PhoneRow({
  code: c,
  onMenu,
}: {
  code: SellerCode;
  onMenu: (code: SellerCode) => void;
}) {
  const t = useCodesT();
  const hydrated = useHydrated();
  const { off, min } = useOffText();
  const text = useRowText();
  return (
    <MovingRow as="li" className="border-border not-first:border-t">
      <div className="relative flex flex-col gap-1 px-4 py-3.5">
        <span className="flex items-center gap-2 pe-10">
          <CodeText code={c.code} />
          <CodeStatusBadge code={c} />
        </span>
        <span className="text-muted-foreground text-[13px]">
          {off(c)} · {min(c)}
        </span>
        <span className="text-muted-foreground text-[13px]">
          {text.period(c)} · {t("usedCount", { used: text.used(c) })}
        </span>
        <Announced code={c} />
        <Button
          variant="icon"
          aria-label={t("menu", { code: c.code })}
          disabled={!hydrated}
          onClick={() => onMenu(c)}
          className="absolute end-2 top-2"
        >
          <Icon icon={MoreHorizontalIcon} size={18} />
        </Button>
      </div>
    </MovingRow>
  );
}

/** Edit first, Delete last (PRD §14.6); an ended code can't be turned on
 * again, and only an active, unannounced one can be announced. */
function MenuItems({
  code,
  onPick,
  onEdit,
  onAnnounce,
  onDelete,
}: { code: SellerCode; onPick: () => void } & RowActions) {
  const t = useCodesT();
  const errorText = useErrorText();
  const action = useCodeAction();
  const ended = code.status === "expired";
  const pick = (go: (code: SellerCode) => void) => () => {
    onPick();
    go(code);
  };
  const toggle = () => {
    onPick();
    action.mutate(
      { kind: "update", id: code.id, body: { isActive: !code.isActive } },
      {
        onSuccess: () =>
          toast.success(
            t(code.isActive ? "pausedToast" : "resumedToast", {
              code: code.code,
            }),
          ),
        onError: (e) => toast.error(errorText(e), { duration: TOAST_MS.error }),
      },
    );
  };
  return (
    <>
      <button type="button" onClick={pick(onEdit)} className={MENU_ROW}>
        <Ripple />
        <Icon icon={PencilEdit02Icon} size={18} />
        {t("edit")}
      </button>
      {!ended && (
        <button type="button" onClick={toggle} className={MENU_ROW}>
          <Ripple />
          <Icon icon={code.isActive ? PauseIcon : PlayIcon} size={18} />
          {t(code.isActive ? "pause" : "resume")}
        </button>
      )}
      {!code.announcement && code.isActive && !ended && (
        <button type="button" onClick={pick(onAnnounce)} className={MENU_ROW}>
          <Ripple />
          <Icon icon={MegaphoneIcon} size={18} />
          {t("announce")}
        </button>
      )}
      <button
        type="button"
        onClick={pick(onDelete)}
        className={cn(MENU_ROW, "text-link")}
      >
        <Ripple />
        <Icon icon={Delete02Icon} size={18} />
        {t("delete")}
      </button>
    </>
  );
}

function RowMenu({ code, ...actions }: { code: SellerCode } & RowActions) {
  const t = useCodesT();
  const hydrated = useHydrated();
  const [open, setOpen] = useState(false);
  const label = t("menu", { code: code.code });
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button variant="icon" aria-label={label} disabled={!hydrated} />
        }
      >
        <Icon icon={MoreHorizontalIcon} size={18} />
      </PopoverTrigger>
      <PopoverContent align="end" aria-label={label} className="w-52 gap-0">
        <MenuItems code={code} onPick={() => setOpen(false)} {...actions} />
      </PopoverContent>
    </Popover>
  );
}

function PhoneMenu({
  code,
  onClose,
  ...actions
}: { code: SellerCode | null; onClose: () => void } & RowActions) {
  // The rows stay while it closes.
  const [shown, setShown] = useState(code);
  if (code && code !== shown) setShown(code);
  return (
    <ResponsiveDialog
      open={code !== null}
      onOpenChange={(open) => !open && onClose()}
    >
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader title={shown?.code ?? ""} />
        <ResponsiveDialogBody className="gap-0 px-3 pb-5">
          {shown && <MenuItems code={shown} onPick={onClose} {...actions} />}
        </ResponsiveDialogBody>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

/** Rows shaped like the table's: the code, its lines, the status. */
function CodesSkeleton() {
  return (
    <div aria-hidden>
      {Array.from({ length: 4 }, (_, i) => (
        <div
          key={i}
          className="border-border flex h-[72px] items-center gap-6 px-4 not-first:border-t md:px-5"
        >
          <span className="flex flex-1 flex-col gap-1.5">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-3 w-36 max-w-full" />
          </span>
          <span className="flex flex-1 flex-col gap-1.5 max-md:hidden">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-24" />
          </span>
          <Skeleton className="h-4 w-24 max-md:hidden" />
          <Skeleton className="h-6 w-16 rounded-full" />
        </div>
      ))}
    </div>
  );
}

function CodeDialog({
  code,
  onClose,
}: {
  code: { code: SellerCode | null } | null;
  onClose: () => void;
}) {
  const t = useCodesT();
  // The form stays while it closes.
  const [shown, setShown] = useState(code);
  if (code && code !== shown) setShown(code);
  const editing = shown?.code;
  return (
    <ResponsiveDialog
      open={code !== null}
      onOpenChange={(o) => !o && onClose()}
    >
      <ResponsiveDialogContent className="md:max-w-[600px]">
        <ResponsiveDialogHeader
          title={
            editing ? t("editTitle", { code: editing.code }) : t("newTitle")
          }
        />
        {shown && (
          <CodeFormBody
            key={editing?.id ?? "new"}
            code={editing ?? null}
            onDone={onClose}
          />
        )}
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

function CodeFormBody({
  code,
  onDone,
}: {
  code: SellerCode | null;
  onDone: () => void;
}) {
  const t = useCodesT();
  const locale = useLocale() as Locale;
  const errorText = useErrorText();
  const action = useCodeAction();
  const ownStore = useSellerSummary().data?.store.name;
  const storeName = useSellerScope() === "vendora" ? "Vendora" : ownStore;
  const [now] = useState(Date.now);
  const [form, setForm] = useState(() => formOf(code, now));
  const [tried, setTried] = useState(false);
  const [taken, setTaken] = useState(false);
  const canAnnounce = !code?.announcement;
  const audience = useCodeAudience(canAnnounce).data?.count;
  const later = Date.parse(form.startsAt) > now;
  const bad: Partial<ReturnType<typeof problems>> = tried ? problems(form) : {};
  const set =
    <K extends keyof CodeForm>(key: K) =>
    (value: CodeForm[K]) =>
      setForm((f) => ({ ...f, [key]: value }));
  const day = (iso: string) => formatDayMonth(iso, locale);
  const id = (key: string) => `code-${key}`;

  const save = () => {
    if (action.isPending) return;
    if (Object.values(problems(form)).some(Boolean)) {
      setTried(true);
      return;
    }
    const body = inputOf(form);
    action.mutate(
      code ? { kind: "update", id: code.id, body } : { kind: "create", body },
      {
        onSuccess: (saved) => {
          const a = form.announce && saved?.announcement;
          toast.success(
            [
              code ? t("savedToast") : t("createdToast", { code: body.code }),
              a &&
                (saved.status === "scheduled"
                  ? t("announceSetToast", { date: day(a.at) })
                  : t("announcedNowToast", { count: audience ?? 0 })),
            ]
              .filter(Boolean)
              .join(" · "),
          );
          onDone();
        },
        onError: (e) => {
          if (
            e instanceof ApiError &&
            e.code === "VALIDATION_ERROR" &&
            JSON.stringify(e.details).includes('"code"')
          ) {
            setTaken(true);
            return;
          }
          toast.error(errorText(e), { duration: TOAST_MS.error });
        },
      },
    );
  };

  const codeError = taken ? t("taken") : bad.code && t(bad.code);

  return (
    <>
      <ResponsiveDialogBody>
        <form
          className="grid grid-cols-1 gap-4 sm:grid-cols-6 [&_label]:leading-5"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <Field
            id={id("code")}
            label={t("code")}
            error={codeError}
            className="sm:col-span-6"
          >
            <span className="flex gap-2">
              <Input
                id={id("code")}
                dir="ltr"
                value={form.code}
                maxLength={20}
                spellCheck={false}
                autoComplete="off"
                placeholder={t("codePlaceholder")}
                aria-invalid={!!codeError}
                aria-describedby={codeError ? `${id("code")}-error` : undefined}
                onChange={(e) => {
                  setTaken(false);
                  set("code")(e.target.value.toUpperCase().replace(/\s/g, ""));
                }}
                className="font-price min-w-0 flex-1 font-bold tracking-[0.04em]"
              />
              <Button
                type="button"
                variant="secondary"
                icon={<Icon icon={MagicWand01Icon} size={18} />}
                onClick={() => {
                  setTaken(false);
                  set("code")(makeCode(storeName));
                }}
                className="h-auto shrink-0"
              >
                {t("makeOne")}
              </Button>
            </span>
          </Field>
          <div className="flex flex-col gap-1.5 sm:col-span-6">
            <span className="text-sm font-semibold">{t("type")}</span>
            <div
              role="group"
              aria-label={t("type")}
              className="bg-muted grid grid-cols-2 gap-0.5 rounded-[10px] p-[3px]"
            >
              {(["percent", "fixed"] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  aria-pressed={form.type === type}
                  onClick={() => set("type")(type)}
                  className="text-muted-foreground hover:text-foreground aria-pressed:bg-background aria-pressed:text-foreground focus-visible:ring-ring h-9 rounded-lg px-3 text-sm font-medium transition-[background-color,color,box-shadow] duration-200 outline-none focus-visible:ring-2 aria-pressed:shadow-[0_1px_3px_rgb(15_16_18/0.12)]"
                >
                  {t(`types.${type}`)}
                </button>
              ))}
            </div>
          </div>
          <Field
            id={id("value")}
            className={
              form.type === "percent" ? "sm:col-span-2" : "sm:col-span-3"
            }
            label={t("discount")}
            error={bad.value && t(bad.value)}
          >
            {form.type === "fixed" ? (
              <MoneyInput
                id={id("value")}
                value={form.value}
                bad={!!bad.value}
                onChange={set("value")}
              />
            ) : (
              <Input
                id={id("value")}
                inputMode="numeric"
                autoComplete="off"
                value={form.value}
                placeholder={formatNumber(10, locale)}
                aria-invalid={!!bad.value}
                aria-describedby={
                  bad.value ? `${id("value")}-error` : undefined
                }
                onChange={(e) => set("value")(e.target.value)}
              />
            )}
          </Field>
          {form.type === "percent" ? (
            <Field
              id={id("max")}
              className="sm:col-span-2"
              label={t("upTo")}
              optional
              error={bad.max && t(bad.max)}
            >
              <MoneyInput
                id={id("max")}
                value={form.max}
                bad={!!bad.max}
                onChange={set("max")}
              />
            </Field>
          ) : null}
          <Field
            id={id("min")}
            className={
              form.type === "percent" ? "sm:col-span-2" : "sm:col-span-3"
            }
            label={t("minOrder")}
            optional
            error={bad.min && t(bad.min)}
          >
            <MoneyInput
              id={id("min")}
              value={form.min}
              bad={!!bad.min}
              onChange={set("min")}
            />
          </Field>
          <Field
            id={id("starts")}
            className="sm:col-span-3"
            label={t("starts")}
          >
            <DateField
              id={id("starts")}
              label={t("starts")}
              value={new Date(form.startsAt)}
              onChange={(d) =>
                d && set("startsAt")(startOfDay(d).toISOString())
              }
              disabled={{ before: startOfDay(now) }}
            />
          </Field>
          <Field
            id={id("ends")}
            className="sm:col-span-3"
            label={t("ends")}
            error={bad.endsAt && t(bad.endsAt)}
          >
            <DateField
              id={id("ends")}
              label={t("ends")}
              value={form.endsAt ? new Date(form.endsAt) : null}
              onChange={(d) => set("endsAt")(d && endOfDay(d).toISOString())}
              disabled={{ before: new Date(form.startsAt) }}
              none={t("noEnd")}
              invalid={!!bad.endsAt}
            />
          </Field>
          <Field
            id={id("total")}
            className="sm:col-span-3"
            label={t("totalUses")}
            optional
            error={bad.total && t(bad.total)}
          >
            <Input
              id={id("total")}
              inputMode="numeric"
              autoComplete="off"
              value={form.total}
              placeholder={t("noLimit")}
              aria-invalid={!!bad.total}
              onChange={(e) => set("total")(e.target.value)}
            />
          </Field>
          <Field
            id={id("per")}
            className="sm:col-span-3"
            label={t("perBuyer")}
            error={bad.perUser && t(bad.perUser)}
          >
            <Input
              id={id("per")}
              inputMode="numeric"
              autoComplete="off"
              value={form.perUser}
              aria-invalid={!!bad.perUser}
              onChange={(e) => set("perUser")(e.target.value)}
            />
          </Field>
          <ScopePicker
            kind="category"
            value={form.categories}
            onChange={set("categories")}
          />
          <ScopePicker
            kind="brand"
            value={form.brands}
            onChange={set("brands")}
          />
          {canAnnounce ? (
            <Switch.Root
              checked={form.announce}
              onCheckedChange={set("announce")}
              nativeButton
              render={<button type="button" />}
              className="group/row border-input hover:border-faint focus-visible:ring-ring relative flex w-full items-center gap-3.5 overflow-hidden rounded-xl border px-4 py-3.5 text-start transition-colors duration-200 outline-none focus-visible:ring-2 sm:col-span-6"
            >
              <Ripple />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <b className="text-sm font-semibold">{t("announce")}</b>
                <small className="text-muted-foreground text-[13px] leading-[1.4]">
                  {t(later ? "audienceLater" : "audience", {
                    count: audience ?? 0,
                    date: day(form.startsAt),
                  })}
                </small>
              </span>
              <SwitchTrack />
            </Switch.Root>
          ) : (
            <p className="text-muted-foreground flex items-start gap-2 text-[13px] leading-[1.45] sm:col-span-6">
              <Icon
                icon={MegaphoneIcon}
                size={16}
                className="mt-px flex-none"
              />
              {code?.status === "scheduled"
                ? t("announceSet", {
                    date: day(code.announcement?.at ?? form.startsAt),
                  })
                : t("announcedTo", {
                    count: code?.announcement?.count ?? 0,
                    date: day(code?.announcement?.at ?? form.startsAt),
                  })}
            </p>
          )}
          <p className="text-muted-foreground flex items-start gap-2 text-[13px] leading-[1.45] sm:col-span-6">
            <Icon
              icon={InformationCircleIcon}
              size={16}
              className="text-faint mt-px flex-none"
            />
            {t("fine")}
          </p>
          <button type="submit" hidden />
        </form>
      </ResponsiveDialogBody>
      <ResponsiveDialogFooter>
        <Button size="lg" loading={action.isPending} onClick={save}>
          {t(code ? "save" : "create")}
        </Button>
      </ResponsiveDialogFooter>
    </>
  );
}

/** "Only these categories / brands": a searchable multi-select of the
 * store's own catalog (PRD §4.14.1), a popover or a sheet on phones, with
 * the picks as chips under it. */
function ScopePicker({
  kind,
  value,
  onChange,
}: {
  kind: "category" | "brand";
  value: ScopeItem[];
  onChange: (value: ScopeItem[]) => void;
}) {
  const t = useT(`seller.codes.scope.${kind}`);
  const tc = useCodesT();
  const phone = useMediaQuery(PHONE_QUERY) === true;
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [sent, setSent] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSent(q.trim()), 250);
    return () => clearTimeout(timer);
  }, [q]);
  // Loads with the form, so it opens straight into the list.
  const options = useCodeScope(kind, sent, true).data;
  const labelId = `code-${kind}-label`;
  const picked = (id: string) => value.some((v) => v.id === id);
  const toggle = (item: ScopeItem) =>
    onChange(
      picked(item.id)
        ? value.filter((v) => v.id !== item.id)
        : [...value, item],
    );

  const trigger = {
    type: "button" as const,
    "aria-labelledby": labelId,
    "data-size": "md",
    "data-placeholder": value.length ? undefined : "",
    className: selectTriggerClass,
    children: (
      <>
        <span className="flex-1 truncate text-start">
          {value.length ? tc("selected", { count: value.length }) : t("all")}
        </span>
        <Icon
          icon={ArrowDown01Icon}
          size={18}
          className="text-muted-foreground"
        />
      </>
    ),
  };
  const list = (
    <Command shouldFilter={false} className={cn(phone && "h-[60dvh]")}>
      <CommandInput
        value={q}
        onValueChange={setQ}
        placeholder={t("search")}
        aria-label={t("search")}
      />
      <CommandList className={cn(phone && "max-h-none flex-1")}>
        {options && (
          <CommandEmpty>
            {sent ? tc("noMatch", { q: sent }) : t("none")}
          </CommandEmpty>
        )}
        {options?.map((o) => (
          <CommandItem
            key={o.id}
            value={o.id}
            checked={picked(o.id)}
            onSelect={() => toggle(o)}
          >
            <span className="min-w-0 flex-1 truncate">{o.name}</span>
            <small className="text-faint text-xs">
              {tc("products", { count: o.productCount })}
            </small>
          </CommandItem>
        ))}
      </CommandList>
    </Command>
  );

  return (
    <div className="flex min-w-0 flex-col gap-1.5 sm:col-span-6">
      <span id={labelId} className="text-sm font-semibold">
        {t("label")}
        <span className="text-muted-foreground ms-1 text-[13px] font-normal">
          {tc("optional")}
        </span>
      </span>
      {phone ? (
        <>
          <button
            {...trigger}
            aria-haspopup="dialog"
            onClick={() => setOpen(true)}
          />
          <ResponsiveDialog open={open} onOpenChange={setOpen}>
            <ResponsiveDialogContent>
              <ResponsiveDialogHeader title={t("title")} />
              <ResponsiveDialogBody className="px-2 py-2">
                {list}
              </ResponsiveDialogBody>
              <ResponsiveDialogFooter>
                <Button size="lg" onClick={() => setOpen(false)}>
                  {tc("done")}
                </Button>
              </ResponsiveDialogFooter>
            </ResponsiveDialogContent>
          </ResponsiveDialog>
        </>
      ) : (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger {...trigger} />
          <PopoverContent align="start" className="w-(--anchor-width)">
            {list}
          </PopoverContent>
        </Popover>
      )}
      {value.length > 0 && (
        <span className="mt-1 flex flex-wrap gap-1.5">
          {value.map((v) => (
            <span
              key={v.id}
              className="bg-muted inline-flex h-[30px] items-center gap-0.5 rounded-full ps-3 pe-1 text-[13px] font-medium"
            >
              {v.name}
              <button
                type="button"
                aria-label={tc("remove", { name: v.name })}
                onClick={() => toggle(v)}
                className="text-muted-foreground hover:bg-border hover:text-foreground grid size-[22px] place-items-center rounded-full transition-colors duration-200"
              >
                <Icon icon={Cancel01Icon} size={14} />
              </button>
            </span>
          ))}
        </span>
      )}
    </div>
  );
}

function AnnounceDialog({
  code,
  onClose,
}: {
  code: SellerCode | null;
  onClose: () => void;
}) {
  const t = useCodesT();
  const locale = useLocale() as Locale;
  const errorText = useErrorText();
  const action = useCodeAction();
  const audience = useCodeAudience(code !== null).data?.count;
  const [shown, setShown] = useState(code);
  if (code && code !== shown) setShown(code);
  const later = shown?.status === "scheduled";
  const date = shown ? formatDayMonth(shown.startsAt, locale) : "";
  const confirm = () => {
    if (action.isPending || !shown) return;
    action.mutate(
      { kind: "announce", id: shown.id },
      {
        onSuccess: () => {
          toast.success(
            later
              ? t("announceSetToast", { date })
              : t("announcedNowToast", { count: audience ?? 0 }),
          );
          onClose();
        },
        onError: (e) => toast.error(errorText(e), { duration: TOAST_MS.error }),
      },
    );
  };
  return (
    <ResponsiveDialog
      open={code !== null}
      onOpenChange={(open) => !open && !action.isPending && onClose()}
    >
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader
          title={t("announceTitle", { code: shown?.code ?? "" })}
        />
        <ResponsiveDialogBody className="py-5">
          <p className="text-muted-foreground text-sm leading-normal">
            {t(later ? "announceTextLater" : "announceText", {
              count: audience ?? 0,
              date,
            })}
          </p>
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter confirm>
          <Button
            size="lg"
            loading={action.isPending}
            disabled={audience === undefined}
            onClick={confirm}
          >
            {t("announceOk")}
          </Button>
          <Button
            variant="ghost"
            disabled={action.isPending}
            onClick={onClose}
            className="font-semibold"
          >
            {t("cancel")}
          </Button>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

function DeleteDialog({
  code,
  onClose,
}: {
  code: SellerCode | null;
  onClose: () => void;
}) {
  const t = useCodesT();
  const errorText = useErrorText();
  const action = useCodeAction();
  const [shown, setShown] = useState(code);
  if (code && code !== shown) setShown(code);
  const confirm = () => {
    if (action.isPending || !shown) return;
    action.mutate(
      { kind: "delete", id: shown.id },
      {
        onSuccess: () => {
          toast.success(t("deletedToast"));
          onClose();
        },
        onError: (e) => toast.error(errorText(e), { duration: TOAST_MS.error }),
      },
    );
  };
  return (
    <ResponsiveDialog
      open={code !== null}
      onOpenChange={(open) => !open && !action.isPending && onClose()}
    >
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader
          title={t("deleteTitle", { code: shown?.code ?? "" })}
        />
        <ResponsiveDialogBody className="py-5">
          <p className="text-muted-foreground text-sm leading-normal">
            {shown?.usedCount
              ? t("deleteUsed", { count: shown.usedCount })
              : t("deleteUnused")}
          </p>
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter confirm>
          <Button
            size="lg"
            variant="destructive"
            loading={action.isPending}
            onClick={confirm}
          >
            {t("deleteOk")}
          </Button>
          <Button
            variant="ghost"
            disabled={action.isPending}
            onClick={onClose}
            className="font-semibold"
          >
            {t("keep")}
          </Button>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
