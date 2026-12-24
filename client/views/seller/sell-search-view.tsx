"use client";

import {
  Add01Icon,
  ArrowRight01Icon,
  PackageAddIcon,
  Search01Icon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import Image from "next/image";
import { parseAsString, useQueryState } from "nuqs";
import { useEffect, useState } from "react";

import { BusyMark } from "~/components/busy-mark";
import { EmptyState } from "~/components/empty-state";
import { Swap } from "~/components/swap";
import { SELL_PAGES } from "~/config/nav";
import { Link } from "~/i18n/navigation";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatMoney } from "~/lib/money";
import { toAsciiDigits } from "~/lib/numbers";
import { cn } from "~/lib/utils";
import { MIN_QUERY, useTrending } from "~/modules/search/queries";
import { useCatalogSearch } from "~/modules/seller/queries";
import { useSellerScope } from "~/modules/seller/scope";
import type { CatalogHit } from "~/modules/seller/types";
import { buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import { PanelPage } from "~/widgets/account-shell/panel-page";

/** A white panel on desktop; on phones a section under an 8px grey band. */
export const PANEL =
  "bg-background max-md:border-muted md:border-border min-w-0 max-md:border-t-8 md:rounded-2xl md:border";
export const TILE =
  "border-muted bg-background relative size-14 shrink-0 overflow-hidden rounded-xl border";
const SEARCH_MS = 300;

/**
 * "Sell a product" (PRD §12.7, boards `SellerSell`, `SellerSellEmpty` and
 * their `Mobile…`): one big search field; before 2 letters an idle state
 * with "Try" chips (the trending searches), then the hits, each opening its
 * offer form.
 */
export function SellSearchView() {
  const t = useT("seller.sell");
  const pages = SELL_PAGES[useSellerScope()];
  const [q, setQ] = useQueryState("q", parseAsString.withDefault(""));
  const [text, setText] = useState(q);
  const [typed, setTyped] = useState(q);
  // Back or a "Try" chip changed it.
  if (q !== typed) {
    setTyped(q);
    setText(q);
  }
  useEffect(() => {
    const next = toAsciiDigits(text).trim();
    if (next === typed) return;
    const timer = setTimeout(() => {
      setTyped(next);
      void setQ(next || null);
    }, SEARCH_MS);
    return () => clearTimeout(timer);
  }, [text, typed, setQ]);

  const searching = q.length >= MIN_QUERY;
  const { data, isPlaceholderData, isFetching } = useCatalogSearch(q);
  const hits = searching ? data : [];
  const state = !searching
    ? "idle"
    : !hits
      ? "loading"
      : hits.length
        ? "hits"
        : "none";

  return (
    <PanelPage
      title={t("title")}
      back={pages.home}
      heading={
        <div className="max-md:hidden">
          <h1 className="text-[26px] font-bold">{t("title")}</h1>
          <p className="text-muted-foreground mt-1 text-sm">{t("intro")}</p>
        </div>
      }
    >
      <section
        aria-label={t("find")}
        className={cn(
          PANEL,
          "flex flex-col gap-3.5 px-4 pt-3 pb-4 max-md:border-t-0 md:mt-5 md:p-5",
        )}
      >
        <label className="border-input text-faint focus-within:border-foreground focus-within:ring-foreground/8 flex h-[52px] items-center gap-2.5 rounded-[14px] border px-4 transition-[border-color,box-shadow] duration-200 focus-within:ring-3">
          <Icon icon={Search01Icon} size={20} />
          <input
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t("search")}
            aria-label={t("searchLabel")}
            autoComplete="off"
            className="text-foreground placeholder:text-faint min-w-0 flex-1 bg-transparent text-base outline-none"
          />
        </label>
        <Swap id={state}>
          {state === "idle" && (
            <Idle
              typing={text.trim().length > 0}
              onTry={(term) => void setQ(term)}
            />
          )}
          {state === "loading" && <HitsSkeleton />}
          {state === "none" && (
            <EmptyState
              size="sm"
              icon={Search01Icon}
              title={t("noHits")}
              description={t("noHitsText")}
              action={
                <Link
                  href={pages.newProduct}
                  className={buttonVariants({ variant: "primary" })}
                >
                  {t("createProduct")}
                </Link>
              }
            />
          )}
          {state === "hits" && hits && (
            <div className="flex flex-col gap-3.5">
              <p className="text-muted-foreground flex items-center gap-2 text-[13px]">
                {t("hits", { count: hits.length })}
                <BusyMark on={isPlaceholderData && isFetching} />
              </p>
              <ul className="border-border flex flex-col overflow-hidden rounded-[14px] border">
                {hits.map((hit) => (
                  <li key={hit.id} className="border-muted not-first:border-t">
                    <Hit hit={hit} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Swap>
      </section>
      {state !== "none" && <NewProductCard />}
    </PanelPage>
  );
}

/** "Can't find your product?": the way into the new product wizard. */
function NewProductCard() {
  const t = useT("seller.sell");
  const pages = SELL_PAGES[useSellerScope()];
  return (
    <div className="border-badge-border bg-background flex items-center gap-[18px] rounded-2xl border border-dashed px-[22px] py-5 max-md:m-4 max-md:flex-wrap max-md:gap-3.5 max-md:p-4 md:mt-5">
      <span className="bg-muted grid size-12 shrink-0 place-items-center rounded-xl">
        <Icon icon={PackageAddIcon} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-[3px] max-md:basis-[calc(100%-62px)]">
        <span className="text-base font-bold">{t("cantFind")}</span>
        <span className="text-muted-foreground text-sm leading-[1.45]">
          {t("cantFindText")}
        </span>
      </span>
      <Link
        href={pages.newProduct}
        className={cn(
          buttonVariants({ variant: "primary" }),
          "gap-1.5 max-md:w-full",
        )}
      >
        <Icon icon={Add01Icon} size={16} />
        {t("createNew")}
      </Link>
    </div>
  );
}

/** Before 2 letters: what to do, and searches to try. */
function Idle({
  typing,
  onTry,
}: {
  typing: boolean;
  onTry: (term: string) => void;
}) {
  const t = useT("seller.sell");
  const terms = useTrending().data?.terms ?? [];
  return (
    <EmptyState
      size="sm"
      icon={Search01Icon}
      title={typing ? t("typeMore") : t("idleTitle")}
      description={typing ? t("typeMoreText") : t("idleText")}
      action={
        terms.length > 0 && (
          <div
            role="group"
            aria-label={t("trySearch")}
            className="flex flex-wrap items-center justify-center gap-2"
          >
            <span className="text-muted-foreground me-0.5 text-[13px]">
              {t("try")}
            </span>
            {terms.slice(0, 4).map((term, i) => (
              <button
                key={term}
                type="button"
                onClick={() => onTry(term)}
                className={`bg-background hover:bg-muted focus-visible:ring-ring pill-center relative h-8 overflow-hidden rounded-full px-3 text-[13px] font-medium shadow-[inset_0_0_0_1px_var(--color-border)] transition-colors duration-200 outline-none focus-visible:ring-2 ${i === 3 ? "max-md:hidden" : ""}`}
              >
                <Ripple />
                {term}
              </button>
            ))}
          </div>
        )
      }
    />
  );
}

function Hit({ hit }: { hit: CatalogHit }) {
  const t = useT("seller.sell");
  const pages = SELL_PAGES[useSellerScope()];
  const locale = useLocale() as Locale;
  const sellers = t("sellers", { count: hit.sellerCount });
  return (
    <Link
      href={`${pages.sell}/${hit.id}`}
      className="group/hit hover:bg-muted/60 focus-visible:ring-ring relative flex items-center gap-3.5 px-3 py-3 transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-inset md:ps-3 md:pe-4"
    >
      <Ripple />
      <span className={TILE}>
        {hit.image && (
          <Image
            src={hit.image}
            alt=""
            fill
            sizes="56px"
            draggable={false}
            className="object-contain p-1"
          />
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
        <span className="line-clamp-2 text-sm leading-snug font-semibold md:text-[15px]">
          {hit.title}
        </span>
        <span className="text-muted-foreground truncate text-[13px]">
          {[hit.brand, hit.category].filter(Boolean).join(" · ")}
        </span>
        <span className="text-muted-foreground truncate text-[13px]">
          {hit.fromPrice === null
            ? sellers
            : `${sellers} · ${t("from", { price: formatMoney(hit.fromPrice, locale) })}`}
        </span>
        {hit.mineCount > 0 && (
          <span className="bg-muted pill-center mt-1 h-6 self-start rounded-full px-2.5 text-xs font-medium md:hidden">
            {t("mine", { count: hit.mineCount, total: hit.variantCount })}
          </span>
        )}
      </span>
      {hit.mineCount > 0 && (
        <span className="bg-muted pill-center h-6 shrink-0 rounded-full px-2.5 text-xs font-medium max-md:hidden">
          {t("mine", { count: hit.mineCount, total: hit.variantCount })}
        </span>
      )}
      <span className="text-link flex shrink-0 items-center gap-0.5 text-sm font-medium max-md:hidden">
        {t("sellThis")}
        <Icon
          icon={ArrowRight01Icon}
          size={16}
          flip
          className="transition-transform duration-300 group-hover/hit:translate-x-[3px] rtl:group-hover/hit:-translate-x-[3px]"
        />
      </span>
      <Icon
        icon={ArrowRight01Icon}
        size={18}
        flip
        className="text-faint shrink-0 md:hidden"
      />
    </Link>
  );
}

function HitsSkeleton() {
  return (
    <div className="flex flex-col gap-3.5" aria-hidden>
      <Skeleton className="h-4 w-20" />
      <div className="border-border flex flex-col overflow-hidden rounded-[14px] border">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="border-muted flex items-center gap-3.5 px-3 py-3 not-first:border-t"
          >
            <Skeleton className="size-14 rounded-xl" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-3/5" />
              <Skeleton className="h-3 w-2/5" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
