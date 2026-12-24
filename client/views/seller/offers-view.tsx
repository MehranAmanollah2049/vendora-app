"use client";

import {
  Add01Icon,
  Delete02Icon,
  MinusSignIcon,
  MoreHorizontalIcon,
  PauseIcon,
  PencilEdit02Icon,
  PlayIcon,
  Tag01Icon,
} from "@hugeicons/core-free-icons";
import {
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryStates,
} from "nuqs";
import { useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useLocale } from "next-intl";
import Image from "next/image";
import {
  memo,
  useDeferredValue,
  type ComponentProps,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";

import { AnimatedNumber } from "~/components/animated-number";
import { Collapse } from "~/components/collapse";
import { EmptyState } from "~/components/empty-state";
import { RollingText } from "~/components/rolling-text";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { StatusBadge, type StatusTone } from "~/components/status-badge";
import { Swap } from "~/components/swap";
import { SELL_PAGES } from "~/config/nav";
import { useHydrated } from "~/hooks/use-hydrated";
import { useMediaQuery } from "~/hooks/use-media-query";
import { Link } from "~/i18n/navigation";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatDayMonth } from "~/lib/dates";
import { formatMoney } from "~/lib/money";
import { formatNumber } from "~/lib/numbers";
import { scrollToTop } from "~/lib/scroll-to-top";
import { cn } from "~/lib/utils";
import { useErrorText } from "~/modules/auth/use-error-text";
import {
  bulkOffers,
  restoreOffers,
  sellerKeys,
  useBulkOffers,
  useDeleteOffer,
  useSellerOffers,
  useStepStock,
  useUpdateOffer,
} from "~/modules/seller/queries";
import { useSellerScope } from "~/modules/seller/scope";
import {
  OFFER_TABS,
  type BulkAction,
  type OfferTab,
  type SellerOffer,
} from "~/modules/seller/types";
import { Button, buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Popover, PopoverContent, PopoverTrigger } from "~/ui/popover";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import { TOAST_MS } from "~/ui/sonner";
import { Tabs, TabsIndicator, TabsList, TabsTrigger } from "~/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "~/ui/tooltip";
import { LoadingMore, PanelPager } from "~/widgets/account-shell/panel-pager";
import { PanelPage } from "~/widgets/account-shell/panel-page";
import { Search } from "~/views/account/orders-view";

import { OfferDialog } from "./offer-dialog";

const params = {
  tab: parseAsStringLiteral(OFFER_TABS).withDefault("all"),
  q: parseAsString.withDefault(""),
  page: parseAsInteger.withDefault(1),
};
/** The panel's own breakpoint: its sidebar and pager start at `md`. */
const PANEL_PHONE = "(max-width: 767.98px)";
const LOW_STOCK = 3;
/** Rows drawn at once; the rest follow in a deferred render (their space
 * kept), so a tab switch paints the first screen without waiting. */
const FIRST_ROWS = 8;
const THUMB =
  "border-muted bg-background relative size-11 shrink-0 overflow-hidden rounded-[10px] border";
const MENU_ROW =
  "hover:bg-muted focus-visible:ring-ring relative flex h-11 w-full items-center gap-2.5 rounded-lg px-2.5 text-start text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset md:h-9 md:text-[13px]";

const nameOf = (o: SellerOffer) =>
  o.variant.label ? `${o.product.title}, ${o.variant.label}` : o.product.title;
const PERCENT = { style: "percent" } as const;
/** Rounds halves up, as the server and the product cards do. */
const percentOff = (price: number, sale: number) =>
  Math.floor(((price - sale) / price) * 100 + 0.5);
const leftOf = (o: SellerOffer) => Math.max(0, o.stock - o.reserved);
const stockTone = (o: SellerOffer): StatusTone =>
  leftOf(o) === 0 ? "danger" : leftOf(o) <= LOW_STOCK ? "wait" : "ok";

/**
 * My offers (PRD §12.7, boards `SellerOffers`, `MobileSellerOffers` and their
 * `…Empty`): tabs with counts, search, a table on desktop (with bulk
 * actions) and rows on phones. Price, sale and stock are edited in a dialog
 * from the ⋯ menu; only stock has an in-row − / + stepper, saved at once.
 * The admin panel shows it for Vendora (10H, boards `AdminVendoraOffers`),
 * with its own title and empty state.
 */
export function SellerOffersView() {
  const t = useT("seller.offers");
  const a = useT("admin.vendoraOffers");
  const scope = useSellerScope();
  const pages = SELL_PAGES[scope];
  const copy = (key: "title" | "intro" | "emptyTitle" | "emptyText") =>
    scope === "vendora" ? a(key) : t(key);
  const [{ tab, q, page }, setParams] = useQueryStates(params);
  const phone = useMediaQuery(PANEL_PHONE);
  const query = useSellerOffers(tab, q, phone ? null : page, phone !== null);
  const { data, isPending, isError, isFetching } = query;
  const meta = data?.pages[0]?.meta;
  const offers = data?.pages.flatMap((p) => p.data) ?? [];
  const panel = useRef<HTMLElement>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [editing, setEditing] = useState<SellerOffer | null>(null);
  const [deleting, setDeleting] = useState<SellerOffer | "bulk" | null>(null);
  const [menuFor, setMenuFor] = useState<SellerOffer | null>(null);
  /** Phones: ticking rows is a mode, as in a native app. */
  const [selecting, setSelecting] = useState(false);
  const endBulk = () => {
    setSelected([]);
    setSelecting(false);
  };
  const toggle = useToggleOffer();
  const toggleOne = (id: string) =>
    setSelected((all) =>
      all.includes(id) ? all.filter((x) => x !== id) : [...all, id],
    );
  // The rows swap once, when the new tab's (or search's) rows are here: the
  // old ones stay put until then.
  const asked = `${tab}-${q}-${phone ? "" : page}`;
  const [shownKey, setShownKey] = useState(asked);
  if (!query.isPlaceholderData && shownKey !== asked) setShownKey(asked);
  const restKey = useDeferredValue(shownKey);
  const drawn = (i: number) => i < FIRST_ROWS || restKey === shownKey;
  // A new tab, search or page starts with nothing ticked.
  const [view, setView] = useState(`${tab}/${q}/${page}`);
  if (view !== `${tab}/${q}/${page}`) {
    setView(`${tab}/${q}/${page}`);
    setSelected([]);
  }

  const state = isError
    ? "error"
    : isPending
      ? "loading"
      : offers.length
        ? "ready"
        : "empty";
  const setPage = (next: number) => {
    void setParams({ page: next === 1 ? null : next });
    scrollToTop(panel.current);
  };
  const sell = (
    <Link href={pages.sell} className={buttonVariants({ variant: "primary" })}>
      <Ripple />
      <Icon icon={Add01Icon} size={18} />
      {t("sellProduct")}
    </Link>
  );
  const search = (className: string) => (
    <Search
      q={q}
      label={t("search")}
      busy={!!q && isFetching}
      onSearch={(next) => void setParams({ q: next || null, page: null })}
      className={className}
    />
  );

  return (
    <PanelPage
      title={copy("title")}
      back={pages.home}
      heading={
        <div className="flex items-start justify-between gap-4 max-md:hidden">
          <div>
            <h1 className="text-[26px] font-bold">{copy("title")}</h1>
            <p className="text-muted-foreground mt-1 text-sm">
              {copy("intro")}
            </p>
          </div>
          {sell}
        </div>
      }
      action={
        <Link
          href={pages.sell}
          aria-label={t("sellProduct")}
          className={buttonVariants({ variant: "icon" })}
        >
          <Icon icon={Add01Icon} />
        </Link>
      }
    >
      <section
        ref={panel}
        aria-label={copy("title")}
        className="bg-background md:border-border md:mt-5 md:rounded-2xl md:border"
      >
        <Tabs
          value={tab}
          onValueChange={(value: OfferTab) =>
            void setParams({ tab: value, page: null })
          }
        >
          <div className="border-border flex items-stretch border-b px-2 md:gap-1 md:px-3">
            <TabsList className="no-scrollbar relative flex flex-1 items-stretch overflow-x-auto md:flex-none md:gap-1">
              {OFFER_TABS.map((value) => (
                <TabButton
                  key={value}
                  value={value}
                  count={meta?.counts[value]}
                />
              ))}
              {/* One underline that slides to the picked tab. */}
              <TabsIndicator
                style={{
                  left: "calc(var(--active-tab-left) + var(--tab-inset))",
                  width: "calc(var(--active-tab-width) - 2 * var(--tab-inset))",
                }}
                className="bg-brand absolute bottom-0 h-0.5 rounded-full transition-[left,width] duration-300 ease-[cubic-bezier(.2,.8,.2,1)] [--tab-inset:8px] motion-reduce:transition-none md:[--tab-inset:12px]"
              />
            </TabsList>
            {search("ms-auto self-center max-md:hidden")}
          </div>
        </Tabs>
        <div className="mx-4 my-3 flex items-center gap-2 md:hidden">
          {search("min-w-0 flex-1")}
          {state === "ready" && (
            <Button
              variant="ghost"
              className="shrink-0 px-3 font-semibold"
              onClick={() => (selecting ? endBulk() : setSelecting(true))}
            >
              {t(selecting ? "done" : "selectMode")}
            </Button>
          )}
        </div>

        <Collapse show={!phone && selected.length > 0}>
          <BulkBar
            offers={offers.filter((o) => selected.includes(o.id))}
            onDelete={() => setDeleting("bulk")}
            onDone={endBulk}
          />
        </Collapse>
        <PhoneBulkBar show={!!phone && selecting && state === "ready"}>
          <BulkBar
            phone
            offers={offers.filter((o) => selected.includes(o.id))}
            onDelete={() => setDeleting("bulk")}
            onDone={endBulk}
          />
        </PhoneBulkBar>

        <Swap id={`${shownKey}-${state}`}>
          {state === "loading" && <OffersSkeleton />}
          {state === "error" && (
            <EmptyState
              icon={Tag01Icon}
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
          {state === "empty" &&
            (meta?.counts.all ? (
              <EmptyState
                icon={Tag01Icon}
                title={t("noMatch")}
                description={t("noMatchText")}
                action={
                  <Button
                    variant="secondary"
                    onClick={() =>
                      void setParams({ tab: null, q: null, page: null })
                    }
                  >
                    {t("showAll")}
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={Tag01Icon}
                title={copy("emptyTitle")}
                description={copy("emptyText")}
                action={sell}
              />
            ))}
          {state === "ready" &&
            (phone ? (
              <ul className="flex flex-col">
                {offers.map((o, i) =>
                  drawn(i) ? (
                    <PhoneRow
                      key={o.id}
                      offer={o}
                      onMenu={setMenuFor}
                      selecting={selecting}
                      checked={selected.includes(o.id)}
                      onCheck={toggleOne}
                    />
                  ) : (
                    <li key={o.id} aria-hidden className="h-24" />
                  ),
                )}
              </ul>
            ) : (
              <OffersTable
                offers={offers}
                selected={selected}
                onSelect={setSelected}
                onToggleOne={toggleOne}
                drawn={drawn}
                onEdit={setEditing}
                onToggle={toggle}
                onDelete={setDeleting}
              />
            ))}
        </Swap>

        {state === "ready" && meta && (
          <>
            <PanelPager
              page={meta.page}
              limit={meta.limit}
              total={meta.total}
              onPage={setPage}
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
      </section>
      <PhoneMenu
        offer={menuFor}
        onClose={() => setMenuFor(null)}
        onEdit={setEditing}
        onToggle={toggle}
        onDelete={setDeleting}
      />
      <OfferDialog offer={editing} onClose={() => setEditing(null)} />
      <DeleteDialog
        target={deleting}
        ids={selected}
        offers={offers}
        onClose={(done) => {
          if (done && deleting === "bulk") endBulk();
          setDeleting(null);
        }}
      />
    </PanelPage>
  );
}

function TabButton({
  value,
  count,
}: {
  value: OfferTab;
  /** Missing while loading: a skeleton pill. */
  count: number | undefined;
}) {
  const t = useT("seller.offers.tabs");
  const hydrated = useHydrated();
  return (
    <TabsTrigger
      value={value}
      disabled={!hydrated}
      className="text-muted-foreground hover:text-foreground data-active:text-foreground focus-visible:ring-ring relative flex h-12 shrink-0 items-center justify-center gap-[5px] rounded-sm px-2 text-[13px] font-medium whitespace-nowrap transition-colors duration-200 outline-none focus-visible:ring-2 md:h-[52px] md:gap-2 md:px-3 md:text-sm"
    >
      {t(value)}
      {count === undefined ? (
        <span className="skeleton size-[18px] shrink-0 rounded-full md:size-5" />
      ) : (
        <AnimatedNumber
          value={count}
          className="pill-center bg-muted text-badge-text h-[18px] min-w-[18px] rounded-full px-[5px] text-[11px] font-bold md:h-5 md:min-w-5 md:px-1.5"
        />
      )}
    </TabsTrigger>
  );
}

function Thumb({
  offer,
  className,
  onClick,
}: {
  offer: SellerOffer;
  className?: string;
  /** Select mode: a tap ticks the row (the box is its control). */
  onClick?: () => void;
}) {
  return (
    <span onClick={onClick} className={cn(THUMB, className)}>
      {offer.product.image && (
        <Image
          src={offer.product.image}
          alt=""
          fill
          sizes="48px"
          draggable={false}
          className="object-contain p-1"
        />
      )}
    </span>
  );
}

function VariantLine({
  offer,
  children,
}: {
  offer: SellerOffer;
  children?: ReactNode;
}) {
  return (
    <small className="text-muted-foreground flex min-w-0 items-center gap-1.5 text-[13px]">
      {offer.variant.hex && (
        <span
          aria-hidden
          style={{ background: offer.variant.hex }}
          className="ring-border size-2.5 shrink-0 rounded-full ring-1"
        />
      )}
      {offer.variant.label && (
        <span className="truncate">{offer.variant.label}</span>
      )}
      {children}
    </small>
  );
}

function Price({
  offer,
  note = false,
}: {
  offer: SellerOffer;
  note?: boolean;
}) {
  const t = useT("seller.offers");
  const locale = useLocale() as Locale;
  return (
    <span className="flex flex-col gap-0.5 whitespace-nowrap">
      {/* As the product card (PRD §14.5): the discount pill beside the old
          price, the price under them. */}
      {offer.salePrice !== null && (
        <span className="flex h-[18px] items-center gap-[5px]">
          <span className="font-price bg-brand text-brand-foreground pill-center h-[18px] rounded-full px-1.5 text-[11px] font-bold">
            <AnimatedNumber
              value={percentOff(offer.price, offer.salePrice) / 100}
              options={PERCENT}
            />
          </span>
          <s className="font-price text-faint text-xs font-medium">
            {formatMoney(offer.price, locale)}
          </s>
        </span>
      )}
      <b className="font-price text-sm leading-5 font-extrabold">
        {formatMoney(offer.salePrice ?? offer.price, locale)}
      </b>
      {note && (
        <small className="text-faint text-xs whitespace-nowrap">
          {offer.saleEndsAt
            ? t("saleUntil", { date: formatDayMonth(offer.saleEndsAt, locale) })
            : t("noSale")}
        </small>
      )}
    </span>
  );
}

function StockStatus({ offer, size }: { offer: SellerOffer; size?: "sm" }) {
  const t = useT("seller.offers");
  const tone = stockTone(offer);
  return (
    <StatusBadge tone={tone} size={size}>
      {t(
        tone === "danger"
          ? "outOfStock"
          : tone === "wait"
            ? "lowStock"
            : "inStock",
      )}
    </StatusBadge>
  );
}

function OfferStatus({ offer, size }: { offer: SellerOffer; size?: "sm" }) {
  const t = useT("seller.offers");
  const [tone, key] =
    offer.status === "active"
      ? (["ok", "active"] as const)
      : offer.status === "paused"
        ? (["off", "paused"] as const)
        : offer.status === "suspended"
          ? (["off", "suspended"] as const)
          : (["wait", "inReview"] as const);
  return (
    <StatusBadge tone={tone} size={size}>
      {t(key)}
    </StatusBadge>
  );
}

const STEP =
  "bg-muted text-foreground hover:bg-border focus-visible:ring-ring relative grid size-7 place-items-center overflow-hidden rounded-lg transition-colors duration-200 outline-none focus-visible:ring-2 aria-disabled:text-faint aria-disabled:hover:bg-muted aria-disabled:cursor-not-allowed";

/** − / + one unit, shown and saved at once.
 * Never below what unpaid orders hold. */
function Stepper({ offer }: { offer: SellerOffer }) {
  const t = useT("seller.offers");
  const locale = useLocale() as Locale;
  const errorText = useErrorText();
  const step = useStepStock(offer.id);
  const stock = offer.stock;
  const [up, setUp] = useState(true);
  const floor = stock <= offer.reserved;
  const name = nameOf(offer);
  const press = (by: 1 | -1) => {
    setUp(by === 1);
    step.mutate(by, {
      onError: (error) =>
        toast.error(errorText(error), { duration: TOAST_MS.error }),
    });
  };
  const less = (
    <button
      type="button"
      aria-label={t("less", { name })}
      aria-disabled={floor}
      onClick={() => !floor && press(-1)}
      className={STEP}
    >
      {!floor && <Ripple />}
      <Icon icon={MinusSignIcon} size={16} />
    </button>
  );
  return (
    <span className="inline-flex items-center gap-1.5">
      {floor ? (
        <Tooltip>
          <TooltipTrigger render={less} />
          <TooltipContent>
            {offer.reserved
              ? t("held", { count: offer.reserved })
              : t("noneLeft")}
          </TooltipContent>
        </Tooltip>
      ) : (
        less
      )}
      <span aria-live="polite" className="min-w-6 text-center">
        <RollingText
          up={up}
          text={formatNumber(stock, locale)}
          className="text-sm font-semibold"
        />
      </span>
      <button
        type="button"
        aria-label={t("more", { name })}
        onClick={() => press(1)}
        className={STEP}
      >
        <Ripple />
        <Icon icon={Add01Icon} size={16} />
      </button>
    </span>
  );
}

const TH = "text-muted-foreground h-11 px-3 text-start text-xs font-medium";
const TD = "border-border h-[68px] border-t px-3 align-middle";

type RowActions = {
  onEdit: (offer: SellerOffer) => void;
  onToggle: (offer: SellerOffer) => void;
  onDelete: (offer: SellerOffer) => void;
};

function OffersTable({
  offers,
  selected,
  onSelect,
  onToggleOne,
  drawn,
  ...actions
}: {
  offers: SellerOffer[];
  selected: string[];
  onSelect: (ids: string[]) => void;
  onToggleOne: (id: string) => void;
  drawn: (index: number) => boolean;
} & RowActions) {
  const t = useT("seller.offers");
  const all = offers.every((o) => selected.includes(o.id));
  return (
    <table className="w-full table-fixed border-collapse">
      <thead>
        <tr>
          <th scope="col" className={cn(TH, "w-12 ps-5")}>
            <input
              type="checkbox"
              checked={all}
              onChange={() =>
                onSelect(
                  all
                    ? selected.filter((id) => !offers.some((o) => o.id === id))
                    : [...new Set([...selected, ...offers.map((o) => o.id)])],
                )
              }
              aria-label={t("selectAll")}
              className="accent-foreground size-[18px] align-middle"
            />
          </th>
          <th scope="col" className={TH}>
            {t("cols.product")}
          </th>
          <th scope="col" className={cn(TH, "w-[160px]")}>
            {t("cols.price")}
          </th>
          <th scope="col" className={cn(TH, "w-[116px]")}>
            {t("cols.stock")}
          </th>
          <th scope="col" className={cn(TH, "w-[132px]")}>
            {t("cols.stockStatus")}
          </th>
          <th scope="col" className={cn(TH, "w-[120px]")}>
            {t("cols.status")}
          </th>
          <th scope="col" className={cn(TH, "w-[72px] pe-5")}>
            <span className="sr-only">{t("cols.actions")}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {offers.map((o, i) =>
          drawn(i) ? (
            <OfferRow
              key={o.id}
              offer={o}
              checked={selected.includes(o.id)}
              onCheck={onToggleOne}
              {...actions}
            />
          ) : (
            <tr key={o.id} aria-hidden>
              <td colSpan={7} className={TD} />
            </tr>
          ),
        )}
      </tbody>
    </table>
  );
}

/** A table row: drawn again only when its own offer or tick changes. */
const OfferRow = memo(function OfferRow({
  offer: o,
  checked,
  onCheck,
  ...actions
}: {
  offer: SellerOffer;
  checked: boolean;
  onCheck: (id: string) => void;
} & RowActions) {
  const t = useT("seller.offers");
  return (
    <tr
      className={cn("transition-colors duration-200", checked && "bg-muted/50")}
    >
      <td className={cn(TD, "ps-5")}>
        <input
          type="checkbox"
          checked={checked}
          onChange={() => onCheck(o.id)}
          aria-label={t("select", { name: nameOf(o) })}
          className="accent-foreground size-[18px] align-middle"
        />
      </td>
      <td className={TD}>
        <span className="flex min-w-0 items-center gap-3">
          <Thumb offer={o} />
          <span className="flex min-w-0 flex-col gap-[3px]">
            <b className="truncate text-sm font-medium">{o.product.title}</b>
            <VariantLine offer={o} />
          </span>
        </span>
      </td>
      <td className={TD}>
        <Price offer={o} note />
      </td>
      <td className={TD}>
        <Stepper offer={o} />
      </td>
      <td className={TD}>
        <StockStatus offer={o} />
      </td>
      <td className={TD}>
        <OfferStatus offer={o} />
      </td>
      <td className={cn(TD, "pe-5 text-end")}>
        <RowMenu offer={o} {...actions} />
      </td>
    </tr>
  );
});

/** A phone row (board `MobileSellerOffers`): ⋯ in the top end corner, so
 * the price line and its stepper run the row's full width. */
const PhoneRow = memo(function PhoneRow({
  offer,
  onMenu,
  selecting,
  checked,
  onCheck,
}: {
  offer: SellerOffer;
  onMenu: (offer: SellerOffer) => void;
  selecting: boolean;
  checked: boolean;
  onCheck: (id: string) => void;
}) {
  const t = useT("seller.offers");
  const hydrated = useHydrated();
  const flagged = stockTone(offer) !== "ok";
  return (
    <li
      className={cn(
        "border-muted relative flex items-start gap-3 px-4 py-3.5 transition-colors duration-200 not-first:border-t",
        selecting && checked && "bg-muted/50",
      )}
    >
      {/* Select mode slides the tick box in; the gap goes with it. */}
      <span
        inert={!selecting}
        className={cn(
          "flex h-12 shrink-0 items-center overflow-hidden transition-[width,margin] duration-200 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none",
          selecting ? "w-[18px]" : "-me-3 w-0",
        )}
      >
        <input
          type="checkbox"
          checked={checked}
          onChange={() => onCheck(offer.id)}
          aria-label={t("select", { name: nameOf(offer) })}
          className="accent-foreground size-[18px] shrink-0"
        />
      </span>
      <Thumb
        offer={offer}
        className="size-12"
        onClick={selecting ? () => onCheck(offer.id) : undefined}
      />
      <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
        <b
          onClick={selecting ? () => onCheck(offer.id) : undefined}
          className="truncate pe-9 text-sm font-medium"
        >
          {offer.product.title}
        </b>
        <VariantLine offer={offer}>
          {flagged && <StockStatus offer={offer} size="sm" />}
          {offer.status !== "active" && <OfferStatus offer={offer} size="sm" />}
        </VariantLine>
        <span className="mt-0.5 flex items-end gap-2">
          <Price offer={offer} />
          <span className="ms-auto">
            <Stepper offer={offer} />
          </span>
        </span>
      </span>
      {!selecting && (
        <Button
          variant="icon"
          aria-label={t("menu", { name: nameOf(offer) })}
          disabled={!hydrated}
          onClick={() => onMenu(offer)}
          className="absolute end-2 top-2"
        >
          <Icon icon={MoreHorizontalIcon} size={18} />
        </Button>
      )}
    </li>
  );
});

/** The phone's bulk actions: a bar that slides up over the tab bar, as a
 * native app's toolbar does in select mode. */
function PhoneBulkBar({
  show,
  children,
}: {
  show: boolean;
  children: ReactNode;
}) {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ y: "100%" }}
          animate={{ y: 0 }}
          exit={{ y: "100%" }}
          transition={{
            duration: reduce ? 0 : 0.25,
            ease: [0.2, 0.8, 0.2, 1],
          }}
          className="bg-background border-border fixed inset-x-0 bottom-0 z-50 border-t px-4 pt-4 pb-[calc(24px+env(safe-area-inset-bottom))] md:hidden"
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** An Undo toast's options. `revert` calls the API itself: the bar or
 * dialog that showed the toast may be gone by the time Undo is pressed. */
function useUndo() {
  const t = useT("seller.offers");
  const errorText = useErrorText();
  const queryClient = useQueryClient();
  return (revert: () => Promise<unknown>) => ({
    duration: TOAST_MS.undo,
    className: "toast-undo",
    action: {
      label: t("undo"),
      onClick: () =>
        void revert().then(
          () => queryClient.invalidateQueries({ queryKey: sellerKeys.all }),
          (e: Error) => toast.error(errorText(e), { duration: TOAST_MS.error }),
        ),
    },
  });
}

/** Pause or resume, with its toast. */
function useToggleOffer() {
  const t = useT("seller.offers");
  const errorText = useErrorText();
  const update = useUpdateOffer();
  return (offer: SellerOffer) => {
    const pause = offer.status === "active";
    update.mutate(
      { id: offer.id, status: pause ? "paused" : "active" },
      {
        onSuccess: () => toast.success(t(pause ? "pausedToast" : "liveToast")),
        onError: (e) => toast.error(errorText(e), { duration: TOAST_MS.error }),
      },
    );
  };
}

/** Edit first, Delete last (PRD §14.6). An offer in review can't be paused
 * or resumed. */
function MenuItems({
  offer,
  onPick,
  onEdit,
  onToggle,
  onDelete,
}: { offer: SellerOffer; onPick: () => void } & RowActions) {
  const t = useT("seller.offers");
  const pick = (go: (offer: SellerOffer) => void) => () => {
    onPick();
    go(offer);
  };
  return (
    <>
      <button type="button" onClick={pick(onEdit)} className={MENU_ROW}>
        <Ripple />
        <Icon icon={PencilEdit02Icon} size={18} />
        {t("edit")}
      </button>
      {offer.status !== "pending" && (
        <button type="button" onClick={pick(onToggle)} className={MENU_ROW}>
          <Ripple />
          <Icon
            icon={offer.status === "active" ? PauseIcon : PlayIcon}
            size={18}
          />
          {t(offer.status === "active" ? "pauseOffer" : "resumeOffer")}
        </button>
      )}
      <button
        type="button"
        onClick={pick(onDelete)}
        className={cn(MENU_ROW, "text-link")}
      >
        <Ripple />
        <Icon icon={Delete02Icon} size={18} />
        {t("deleteOffer")}
      </button>
    </>
  );
}

/** The desktop ⋯: a popover, drawn only while open. */
function RowMenu({ offer, ...actions }: { offer: SellerOffer } & RowActions) {
  const t = useT("seller.offers");
  const hydrated = useHydrated();
  const [open, setOpen] = useState(false);
  const label = t("menu", { name: nameOf(offer) });
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button variant="icon" aria-label={label} disabled={!hydrated} />
        }
      >
        <Icon icon={MoreHorizontalIcon} size={18} />
      </PopoverTrigger>
      <PopoverContent align="end" aria-label={label} className="w-48 gap-0">
        <MenuItems offer={offer} onPick={() => setOpen(false)} {...actions} />
      </PopoverContent>
    </Popover>
  );
}

/** The phone ⋯: one sheet for every row. */
function PhoneMenu({
  offer,
  onClose,
  ...actions
}: { offer: SellerOffer | null; onClose: () => void } & RowActions) {
  const t = useT("seller.offers");
  // The rows stay while it closes.
  const [shown, setShown] = useState(offer);
  if (offer && offer !== shown) setShown(offer);
  return (
    <ResponsiveDialog
      open={offer !== null}
      onOpenChange={(open) => !open && onClose()}
    >
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader
          title={t("menuTitle")}
          description={shown && nameOf(shown)}
        />
        <ResponsiveDialogBody className="gap-0 px-3 pb-5">
          {shown && <MenuItems offer={shown} onPick={onClose} {...actions} />}
        </ResponsiveDialogBody>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

/** A bulk action that has nothing to act on: greyed, with the reason on
 * hover and focus (PRD §14.5). */
function BulkButton({
  off,
  reason,
  onClick,
  ...props
}: {
  off: boolean;
  reason: string;
} & ComponentProps<typeof Button>) {
  if (!off) return <Button onClick={onClick} {...props} />;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            {...props}
            aria-disabled
            className={cn(
              props.className,
              "text-faint hover:bg-background cursor-not-allowed",
            )}
          />
        }
      />
      <TooltipContent>{reason}</TooltipContent>
    </Tooltip>
  );
}

function BulkBar({
  offers,
  phone = false,
  onDelete,
  onDone,
}: {
  /** The ticked ones. */
  offers: SellerOffer[];
  /** In the phone's bottom bar, where it shows with nothing ticked too. */
  phone?: boolean;
  onDelete: () => void;
  onDone: () => void;
}) {
  // The words stay while the bar closes.
  const [kept, setKept] = useState(offers);
  const key = offers.map((o) => `${o.id}:${o.status}`).join();
  if (offers.length && key !== kept.map((o) => `${o.id}:${o.status}`).join()) {
    setKept(offers);
  }
  if (!offers.length && !phone) offers = kept;
  const ids = offers.map((o) => o.id);
  // In review: neither paused nor resumed (PRD §3.8).
  const canPause = offers.some((o) => o.status === "active");
  const canResume = offers.some((o) => o.status === "paused");
  const size = phone ? "md" : "sm";
  const t = useT("seller.offers");
  const errorText = useErrorText();
  const bulk = useBulkOffers();
  const scope = useSellerScope();
  const undo = useUndo();
  const [running, setRunning] = useState<BulkAction | null>(null);
  const run = (action: "pause" | "resume") => {
    setRunning(action);
    bulk.mutate(
      { ids, action },
      {
        onSuccess: ({ changed, changedIds }) => {
          toast.success(
            t(action === "pause" ? "bulkPaused" : "bulkLive", {
              count: changed,
            }),
            changed
              ? undo(() =>
                  bulkOffers(
                    {
                      ids: changedIds,
                      action: action === "pause" ? "resume" : "pause",
                    },
                    scope,
                  ),
                )
              : undefined,
          );
          onDone();
        },
        onError: (e) => toast.error(errorText(e), { duration: TOAST_MS.error }),
        onSettled: () => setRunning(null),
      },
    );
  };
  return (
    <div
      role="region"
      aria-label={t("selected", { count: ids.length })}
      className={cn(
        "flex gap-2",
        phone
          ? "flex-col"
          : "border-border bg-muted/60 items-center border-b px-5 py-2.5",
      )}
    >
      <b
        className={cn(
          "text-sm font-semibold whitespace-nowrap",
          phone ? "text-muted-foreground text-[13px] font-medium" : "me-2",
        )}
      >
        {t("selected", { count: ids.length })}
      </b>
      <div
        className={phone ? "grid grid-cols-3 gap-2" : "flex items-center gap-2"}
      >
        <BulkButton
          off={!canPause}
          reason={t(ids.length ? "noneActive" : "pickFirst")}
          variant="secondary"
          size={size}
          loading={running === "pause"}
          icon={<Icon icon={PauseIcon} size={16} />}
          onClick={() => run("pause")}
        >
          {t("pause")}
        </BulkButton>
        <BulkButton
          off={!canResume}
          reason={t(ids.length ? "nonePaused" : "pickFirst")}
          variant="secondary"
          size={size}
          loading={running === "resume"}
          icon={<Icon icon={PlayIcon} size={16} />}
          onClick={() => run("resume")}
        >
          {t("resume")}
        </BulkButton>
        <BulkButton
          off={!ids.length}
          reason={t("pickFirst")}
          variant="secondary"
          size={size}
          className="text-link"
          icon={<Icon icon={Delete02Icon} size={16} />}
          onClick={onDelete}
        >
          {t("delete")}
        </BulkButton>
        {!phone && (
          <Button variant="ghost" size="sm" onClick={onDone}>
            {t("clear")}
          </Button>
        )}
      </div>
    </div>
  );
}

/** "Delete?" for one offer or the ticked ones. One unpaid orders hold
 * can't go: it offers Pause instead. */
function DeleteDialog({
  target,
  ids,
  offers,
  onClose,
}: {
  target: SellerOffer | "bulk" | null;
  ids: string[];
  offers: SellerOffer[];
  onClose: (done: boolean) => void;
}) {
  const t = useT("seller.offers");
  const errorText = useErrorText();
  const remove = useDeleteOffer();
  const update = useUpdateOffer();
  const bulk = useBulkOffers();
  const scope = useSellerScope();
  const undo = useUndo();
  // The words stay while it closes.
  const [shown, setShown] = useState(target);
  if (target && target !== shown) setShown(target);
  const busy = remove.isPending || update.isPending || bulk.isPending;
  const failed = (e: Error) =>
    toast.error(errorText(e), { duration: TOAST_MS.error });

  const one = shown !== "bulk" ? shown : null;
  const held = one
    ? one.reserved > 0
    : offers.some((o) => ids.includes(o.id) && o.reserved > 0);
  const title = one
    ? t(held ? "heldTitle" : "deleteTitle")
    : t("bulkDeleteTitle", { count: ids.length });
  const text = one
    ? held
      ? t("heldText")
      : t("deleteText", { name: nameOf(one) })
    : held
      ? t("bulkHeldText")
      : t("bulkDeleteText");

  const confirm = () => {
    if (busy || !shown) return;
    if (shown === "bulk") {
      bulk.mutate(
        { ids, action: "delete" },
        {
          onSuccess: ({ changed, paused, changedIds, pausedIds }) => {
            // One Undo brings back all of it: the deleted and the paused.
            const back = undo(() =>
              Promise.all([
                changedIds.length && restoreOffers(changedIds, scope),
                pausedIds.length &&
                  bulkOffers({ ids: pausedIds, action: "resume" }, scope),
              ]),
            );
            if (changed)
              toast.success(t("bulkDeleted", { count: changed }), back);
            if (paused) {
              toast.info(
                t("bulkPaused", { count: paused }),
                changed ? undefined : back,
              );
            }
            onClose(true);
          },
          onError: failed,
        },
      );
    } else if (held) {
      update.mutate(
        { id: shown.id, status: "paused" },
        {
          onSuccess: () => {
            toast.success(t("pausedToast"));
            onClose(true);
          },
          onError: failed,
        },
      );
    } else {
      const { id } = shown;
      remove.mutate(id, {
        onSuccess: () => {
          toast.success(
            t("deleted"),
            undo(() => restoreOffers([id], scope)),
          );
          onClose(true);
        },
        onError: failed,
      });
    }
  };

  return (
    <ResponsiveDialog
      open={target !== null}
      onOpenChange={(open) => !open && !busy && onClose(false)}
    >
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader title={title} />
        <ResponsiveDialogBody className="py-5">
          <p className="text-muted-foreground text-sm leading-normal">{text}</p>
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter confirm>
          <Button
            size="lg"
            loading={busy}
            variant={one && held ? "primary" : "destructive"}
            onClick={confirm}
          >
            {one && held ? t("pauseOffer") : t(one ? "deleteOffer" : "delete")}
          </Button>
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => onClose(false)}
            className="font-semibold"
          >
            {t("keep")}
          </Button>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

function OffersSkeleton() {
  return (
    <div aria-hidden className="flex flex-col">
      {Array.from({ length: 6 }, (_, i) => (
        <div
          key={i}
          className="border-muted md:border-border flex items-center gap-3 px-4 py-3.5 not-first:border-t md:h-[68px] md:px-5 md:py-0"
        >
          <Skeleton className="size-[18px] rounded-[5px] max-md:hidden" />
          <Skeleton className="size-11 rounded-[10px]" />
          <span className="flex min-w-0 flex-1 flex-col gap-2">
            <Skeleton className="h-3.5 w-48 max-w-full" />
            <Skeleton className="h-3 w-24" />
          </span>
          <Skeleton className="h-4 w-16 max-md:hidden" />
          <Skeleton className="h-7 w-[88px] rounded-lg" />
          <Skeleton className="h-6 w-20 rounded-full max-md:hidden" />
          <Skeleton className="h-6 w-16 rounded-full max-md:hidden" />
          <Skeleton className="size-8 rounded-lg" />
        </div>
      ))}
    </div>
  );
}
