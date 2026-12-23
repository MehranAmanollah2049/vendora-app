"use client";

import {
  Add01Icon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  PackageIcon,
  PencilEdit02Icon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import Image from "next/image";
import { parseAsInteger, parseAsStringLiteral, useQueryStates } from "nuqs";
import { useRef, type ReactNode } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { EmptyState } from "~/components/empty-state";
import { StatusBadge, type StatusTone } from "~/components/status-badge";
import { Swap } from "~/components/swap";
import { SELLER_NAV } from "~/config/nav";
import { useHydrated } from "~/hooks/use-hydrated";
import { useMediaQuery } from "~/hooks/use-media-query";
import { Link } from "~/i18n/navigation";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatDayMonth } from "~/lib/dates";
import { scrollToTop } from "~/lib/scroll-to-top";
import { cn } from "~/lib/utils";
import { useMyProducts } from "~/modules/seller/queries";
import type { SellerSuggestion, Submission } from "~/modules/seller/types";
import { Button, buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import { Tabs, TabsIndicator, TabsList, TabsTrigger } from "~/ui/tabs";
import { LoadingMore, PanelPager } from "~/widgets/account-shell/panel-pager";
import { PanelPage } from "~/widgets/account-shell/panel-page";

const TABS = ["submissions", "suggestions"] as const;
type Tab = (typeof TABS)[number];
const params = {
  tab: parseAsStringLiteral(TABS).withDefault("submissions"),
  page: parseAsInteger.withDefault(1),
};
/** The panel's own breakpoint, as My offers. */
const PANEL_PHONE = "(max-width: 767.98px)";
const NEW_PRODUCT = `${SELLER_NAV.sell.href}/new`;

/** A status as its pill: in review, live, rejected (no timer, PRD §4.13). */
const PILL: Record<string, [StatusTone, string]> = {
  pending: ["wait", "inReview"],
  approved: ["ok", "approved"],
  rejected: ["danger", "rejected"],
  hidden: ["off", "hidden"],
  merged: ["off", "merged"],
};

/**
 * My products (PRD §12.7, boards `SellerProducts`, `MobileSellerProducts`
 * and their `…Empty`): the products the store sent with their review
 * status (a rejected one shows the reason and "Edit and send again"), and
 * the edits it suggested for live products. Paged on desktop, more on scroll
 * on phones.
 */
export function SellerProductsView() {
  const t = useT("seller.products");
  const [{ tab, page }, setParams] = useQueryStates(params);
  const phone = useMediaQuery(PANEL_PHONE);
  const on = phone !== null;
  const at = phone ? null : page;
  const submissions = useMyProducts(
    "products",
    at,
    on && tab === "submissions",
  );
  const suggestions = useMyProducts(
    "suggestions",
    at,
    on && tab === "suggestions",
  );
  const query = tab === "submissions" ? submissions : suggestions;
  const meta = query.data?.pages[0]?.meta;
  const counts = (submissions.data ?? suggestions.data)?.pages[0]?.meta.counts;
  const rows: (Submission | SellerSuggestion)[] =
    query.data?.pages.flatMap(
      (p): (Submission | SellerSuggestion)[] => p.data,
    ) ?? [];
  const panel = useRef<HTMLElement>(null);
  const state = query.isError
    ? "error"
    : query.isPending
      ? "loading"
      : rows.length
        ? "ready"
        : "empty";
  const setPage = (next: number) => {
    void setParams({ page: next === 1 ? null : next });
    scrollToTop(panel.current);
  };
  const create = (label: string) => (
    <Link href={NEW_PRODUCT} className={buttonVariants({ variant: "primary" })}>
      <Ripple />
      <Icon icon={Add01Icon} size={18} />
      {label}
    </Link>
  );

  return (
    <PanelPage
      title={t("title")}
      back="/seller"
      heading={
        <div className="flex items-start justify-between gap-4 max-md:hidden">
          <div>
            <h1 className="text-[26px] font-bold">{t("title")}</h1>
            <p className="text-muted-foreground mt-1 text-sm">{t("intro")}</p>
          </div>
          {create(t("newProduct"))}
        </div>
      }
      action={
        <Link
          href={NEW_PRODUCT}
          aria-label={t("newProduct")}
          className={buttonVariants({ variant: "icon" })}
        >
          <Icon icon={Add01Icon} />
        </Link>
      }
    >
      <section
        ref={panel}
        aria-label={t("title")}
        className="bg-background md:border-border md:mt-5 md:rounded-2xl md:border"
      >
        <Tabs
          value={tab}
          onValueChange={(value: Tab) =>
            void setParams({
              tab: value === "submissions" ? null : value,
              page: null,
            })
          }
        >
          <div className="border-border flex items-stretch border-b px-2 md:px-3">
            <TabsList className="relative flex flex-1 items-stretch md:flex-none md:gap-1 max-md:[&>*]:flex-1">
              {TABS.map((value) => (
                <TabButton key={value} value={value} count={counts?.[value]} />
              ))}
              <TabsIndicator
                style={{
                  left: "calc(var(--active-tab-left) + var(--tab-inset))",
                  width: "calc(var(--active-tab-width) - 2 * var(--tab-inset))",
                }}
                className="bg-brand absolute bottom-0 h-0.5 rounded-full transition-[left,width] duration-300 ease-[cubic-bezier(.2,.8,.2,1)] [--tab-inset:8px] motion-reduce:transition-none md:[--tab-inset:12px]"
              />
            </TabsList>
          </div>
        </Tabs>

        <Swap id={`${tab}-${at ?? ""}-${state}`}>
          {state === "loading" && <RowsSkeleton />}
          {state === "error" && (
            <EmptyState
              icon={PackageIcon}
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
            (tab === "submissions" ? (
              <EmptyState
                icon={PackageIcon}
                title={t("noSubmissions")}
                description={t("noSubmissionsText")}
                action={create(t("createProduct"))}
              />
            ) : (
              <EmptyState
                icon={PencilEdit02Icon}
                title={t("noSuggestions")}
                description={t("noSuggestionsText")}
              />
            ))}
          {state === "ready" && (
            <ul className="flex flex-col">
              {tab === "submissions"
                ? (rows as Submission[]).map((s) => (
                    <SubmissionRow key={s.id} submission={s} />
                  ))
                : (rows as SellerSuggestion[]).map((s) => (
                    <SuggestionRow key={s.id} suggestion={s} />
                  ))}
            </ul>
          )}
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
                busy={query.isFetching}
                onMore={() =>
                  void query.fetchNextPage({ cancelRefetch: false })
                }
              />
            )}
          </>
        )}
      </section>
    </PanelPage>
  );
}

function TabButton({
  value,
  count,
}: {
  value: Tab;
  /** Missing while loading: a skeleton pill. */
  count: number | undefined;
}) {
  const t = useT("seller.products.tabs");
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

const THUMB =
  "border-muted bg-background relative size-14 shrink-0 overflow-hidden rounded-xl border md:size-16";

function Row({
  image,
  title,
  status,
  meta,
  children,
}: {
  image: string | null;
  title: string;
  status: string;
  meta: string;
  children: ReactNode;
}) {
  const t = useT("seller.products.status");
  const [tone, key] = PILL[status] ?? PILL.hidden!;
  return (
    <li className="border-border flex gap-3 border-t px-4 py-3.5 first:border-t-0 md:gap-4 md:px-5 md:py-[18px]">
      <span className={THUMB}>
        {image && (
          <Image
            src={image}
            alt=""
            fill
            sizes="64px"
            draggable={false}
            className="object-contain p-1"
          />
        )}
      </span>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
        <div className="flex w-full items-start justify-between gap-3 max-md:flex-col max-md:gap-1.5">
          <b className="text-sm leading-snug font-semibold md:text-[15px]">
            {title}
          </b>
          <StatusBadge tone={tone}>{t(key)}</StatusBadge>
        </div>
        <small className="text-muted-foreground text-[13px]">{meta}</small>
        {children}
      </div>
    </li>
  );
}

/** The line under a row in review or live. */
function Note({ ok, children }: { ok?: boolean; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-[13px] font-medium",
        ok ? "text-best" : "text-place-strong",
      )}
    >
      <Icon
        icon={ok ? CheckmarkCircle02Icon : Clock01Icon}
        size={14}
        className="shrink-0"
      />
      {children}
    </span>
  );
}

/** Why an admin said no. */
function Reason({ children }: { children: ReactNode }) {
  return (
    <div className="bg-brand-soft text-link-hover flex w-full flex-col gap-2.5 rounded-xl px-3 py-2.5 text-[13px] leading-normal">
      {children}
    </div>
  );
}

function SubmissionRow({ submission: s }: { submission: Submission }) {
  const t = useT("seller.products");
  const locale = useLocale() as Locale;
  return (
    <Row
      image={s.image}
      title={s.title}
      status={s.status}
      meta={[
        s.brand,
        s.category,
        t("sent", { date: formatDayMonth(s.createdAt, locale) }),
      ]
        .filter(Boolean)
        .join(" · ")}
    >
      {s.status === "pending" && <Note>{t("wait")}</Note>}
      {s.status === "approved" && (
        <Note ok>
          {s.offerCount ? t("liveOffers", { count: s.offerCount }) : t("live")}
        </Note>
      )}
      {s.status === "rejected" && (
        <Reason>
          {s.reason && <span>{s.reason}</span>}
          <Link
            href={`${SELLER_NAV.products.href}/${s.id}/edit`}
            className="bg-background hover:bg-brand-soft/40 focus-visible:ring-link relative inline-flex h-8 items-center gap-1.5 self-start overflow-hidden rounded-lg px-3 text-[13px] font-semibold transition-colors duration-200 outline-none focus-visible:ring-2"
          >
            <Ripple />
            <Icon icon={PencilEdit02Icon} size={16} />
            {t("resubmit")}
          </Link>
        </Reason>
      )}
    </Row>
  );
}

function SuggestionRow({ suggestion: s }: { suggestion: SellerSuggestion }) {
  const t = useT("seller.products");
  const tf = useT("seller.suggest.fields");
  const locale = useLocale() as Locale;
  return (
    <Row
      image={s.product.image}
      title={s.product.title}
      status={s.status}
      meta={`${tf(s.field)} · ${t("sent", { date: formatDayMonth(s.createdAt, locale) })}`}
    >
      <p
        className="text-badge-text line-clamp-3 text-sm leading-normal"
        lang="en"
      >
        “{s.text}”
      </p>
      {s.status === "pending" && <Note>{t("wait")}</Note>}
      {s.status === "approved" && <Note ok>{t("applied")}</Note>}
      {s.status === "rejected" && s.reason && <Reason>{s.reason}</Reason>}
    </Row>
  );
}

function RowsSkeleton() {
  return (
    <ul aria-hidden className="flex flex-col">
      {[0, 1, 2].map((i) => (
        <li
          key={i}
          className="border-border flex gap-3 border-t px-4 py-3.5 first:border-t-0 md:gap-4 md:px-5 md:py-[18px]"
        >
          <Skeleton className="size-14 shrink-0 rounded-xl md:size-16" />
          <div className="flex flex-1 flex-col gap-2 pt-0.5">
            <div className="flex justify-between gap-3">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-6 w-20 rounded-full max-md:hidden" />
            </div>
            <Skeleton className="h-3.5 w-1/3" />
            <Skeleton className="h-3.5 w-2/5" />
          </div>
        </li>
      ))}
    </ul>
  );
}
