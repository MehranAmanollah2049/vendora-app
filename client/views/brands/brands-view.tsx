"use client";

import Image from "next/image";
import {
  AlertCircleIcon,
  ArrowRight01Icon,
  Search01Icon,
  Tag01Icon,
} from "@hugeicons/core-free-icons";
import { AnimatePresence } from "motion/react";
import { useLocale } from "next-intl";
import { parseAsString, useQueryStates } from "nuqs";
import type { ReactNode } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { Breadcrumb } from "~/components/breadcrumb";
import { Collapse } from "~/components/collapse";
import { CountChip } from "~/components/count-chip";
import { EmptyState } from "~/components/empty-state";
import { Glide } from "~/components/glide";
import { Moving } from "~/components/moving";
import { Swap } from "~/components/swap";
import { useHydrated } from "~/hooks/use-hydrated";
import { Link } from "~/i18n/navigation";
import { dirOf, type Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { normalizeSearch } from "~/lib/normalize-search";
import { BrandLogo } from "~/modules/brands/components/brand-logo";
import { useBrands } from "~/modules/brands/queries";
import type { Brand, BrandIndex } from "~/modules/brands/types";
import { CategoryIcon } from "~/modules/categories/components/category-icon";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import { BackButton } from "~/widgets/phone-bars/back-button";
import {
  useVoiceField,
  VoiceButton,
  VoiceStatus,
} from "~/widgets/search/voice";

const SECTION = "flex flex-col gap-3 px-4 py-4 md:gap-3.5 md:px-6 md:py-0";
const BAND = "bg-muted h-2 md:hidden";
const TOP =
  "flex gap-2.5 max-md:-mx-4 max-md:snap-x max-md:snap-mandatory max-md:scroll-px-4 max-md:[scrollbar-width:none] max-md:overflow-x-auto max-md:px-4 md:grid md:grid-cols-2 md:gap-3 lg:grid-cols-4";
const TOP_CARD =
  "rounded-2xl max-md:w-[236px] max-md:shrink-0 max-md:snap-start";
/** On phones, rows that scroll sideways to the screen's edges. */
const ROW =
  "max-md:-mx-4 max-md:[scrollbar-width:none] max-md:overflow-x-auto max-md:px-4";
const LETTER_SECTION =
  "border-border scroll-mt-[calc(112px+env(safe-area-inset-top))] border-b pt-3.5 pb-1 outline-none md:grid md:scroll-mt-14 md:grid-cols-[64px_minmax(0,1fr)] md:gap-4 md:py-5";
const CARDS = "md:grid md:grid-cols-2 md:gap-2.5 lg:grid-cols-3 xl:grid-cols-4";

/** `/brands` (PRD §12.13, boards `Brands` and `MobileBrands`). */
export function BrandsView() {
  const t = useT();
  const { data, isError, isFetching, refetch } = useBrands();
  return (
    <Frame>
      <Swap
        id={
          data?.brands.length
            ? "ready"
            : data
              ? "empty"
              : isError
                ? "error"
                : "loading"
        }
      >
        {data?.brands.length ? (
          <Index {...data} />
        ) : data ? (
          <EmptyState
            icon={Tag01Icon}
            title={t("brands.emptyTitle")}
            description={t("brands.emptyText")}
          />
        ) : isError ? (
          <EmptyState
            icon={AlertCircleIcon}
            title={t("brands.loadFailed")}
            action={
              <Button
                variant="secondary"
                loading={isFetching}
                onClick={() => void refetch()}
              >
                {t("auth.code.retry")}
              </Button>
            }
          />
        ) : (
          <IndexSkeleton />
        )}
      </Swap>
    </Frame>
  );
}

/** The page while the server prepares it. */
export function BrandsSkeleton() {
  return (
    <Frame>
      <IndexSkeleton />
    </Frame>
  );
}

function Frame({ children }: { children: ReactNode }) {
  const t = useT();
  return (
    <>
      {/* No search here: the page has its own. */}
      <div className="bg-background border-border sticky top-0 z-30 border-b pt-[env(safe-area-inset-top)] md:hidden">
        <div className="flex h-14 items-center gap-1 px-2">
          <BackButton href="/" />
          <h1 className="min-w-0 flex-1 truncate text-[17px] font-bold">
            {t("shell.brands")}
          </h1>
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-[1320px] flex-col md:gap-[18px] md:pt-[18px] md:pb-14">
        <div className="px-6 max-md:hidden">
          <Breadcrumb page={t("shell.brands")} />
        </div>
        {children}
      </div>
    </>
  );
}

const Title = ({ search }: { search: ReactNode }) => {
  const t = useT();
  return (
    <div className="flex flex-col gap-3 px-4 pt-2 pb-4 md:flex-row md:items-end md:gap-4 md:px-6 md:py-0">
      <div className="min-w-0 flex-1">
        <h1 className="text-[28px] leading-9 font-bold max-md:hidden ltr:tracking-[-0.03em]">
          {t("shell.brands")}
        </h1>
        <p className="text-muted-foreground max-w-[560px] text-sm leading-normal md:mt-1.5">
          {t("brands.intro")}
        </p>
      </div>
      {search}
    </div>
  );
};

function Index({ brands, top }: BrandIndex) {
  const t = useT();
  const hydrated = useHydrated();
  const [{ q, category }, setParams] = useQueryStates({
    q: parseAsString.withDefault(""),
    category: parseAsString,
  });

  const search = (text: string) => void setParams({ q: text });
  const [scope, voice] = useVoiceField({
    meaning: "brands",
    onText: search,
    onDone: search,
  });

  // Half a sentence finds nothing.
  const asked = voice.busy ? "" : q;
  // The slug is the English name, so "apple" finds اپل too.
  const words = normalizeSearch(asked).split(" ");
  const matching = brands.filter(({ name, slug }) => {
    const text = normalizeSearch(`${name} ${slug}`);
    return words.every((word) => text.includes(word));
  });

  const departments = new Map<string, { name: string; count: number }>();
  for (const { slug, name } of brands.flatMap((b) => b.departments)) {
    const count = (departments.get(slug)?.count ?? 0) + 1;
    departments.set(slug, { name, count });
  }
  // A hand-typed category is none.
  const chosen = departments.get(category ?? "");
  const hits = chosen
    ? matching.filter((b) => b.departments.some((d) => d.slug === category))
    : matching;
  const letters = [...Map.groupBy(hits, (b) => b.letter)];

  const jump = (letter: string) => {
    const section = document.getElementById(`letter-${letter}`)!;
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    section.focus({ preventScroll: true });
    section.scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
  };

  return (
    <div className="flex flex-col md:gap-[18px]">
      <div ref={scope}>
        <Title
          search={
            <label className="bg-muted text-faint focus-within:border-foreground focus-within:bg-background flex h-11 items-center gap-2 rounded-lg border border-transparent px-3 transition-colors duration-200 md:h-[38px] md:w-80">
              <Icon icon={Search01Icon} size={16} />
              <input
                type="search"
                value={q}
                disabled={!hydrated}
                onChange={(event) => {
                  voice.stop();
                  search(event.target.value);
                }}
                placeholder={t("brands.search")}
                aria-label={t("brands.search")}
                className="text-foreground placeholder:text-faint min-w-0 flex-1 bg-transparent text-base outline-none md:text-[13px] [&::-webkit-search-cancel-button]:hidden"
              />
              <VoiceButton voice={voice} className="-me-2" />
            </label>
          }
        />
        <VoiceStatus
          state={voice.state}
          className="px-4 md:ms-auto md:me-6 md:w-80 md:px-0"
        />
      </div>
      <Collapse show={!asked.trim()}>
        <div className={BAND} />
        {/* Below: room for the cards' hover shadow. */}
        <section aria-labelledby="top-brands" className={`${SECTION} md:pb-5`}>
          <div className="flex items-baseline gap-2.5">
            <h2
              id="top-brands"
              className="text-base font-bold md:text-xl ltr:tracking-[-0.01em]"
            >
              {t("brands.top")}
            </h2>
            <p className="text-faint text-xs md:text-[13px]">
              {t("brands.topNote")}
            </p>
          </div>
          <ul className={TOP}>
            {top.map((slug) => (
              <li key={slug} className="flex max-md:shrink-0">
                <TopCard brand={brands.find((b) => b.slug === slug)!} />
              </li>
            ))}
          </ul>
        </section>
      </Collapse>
      <div className={BAND} />
      <section aria-labelledby="all-brands" className={SECTION}>
        <div className="flex items-baseline gap-2.5">
          <h2
            id="all-brands"
            className="text-base font-bold md:text-xl ltr:tracking-[-0.01em]"
          >
            {t("brands.all")}
          </h2>
          <p role="status" className="text-faint text-xs md:text-[13px]">
            {t.rich(chosen ? "brands.countIn" : "brands.count", {
              count: hits.length,
              name: chosen?.name ?? "",
              n: () => <AnimatedNumber value={hits.length} />,
            })}
          </p>
        </div>
        <div
          role="group"
          aria-label={t("shell.categories")}
          // Room for the focus ring.
          className={`${ROW} -my-1 flex gap-2 py-1 md:flex-wrap`}
        >
          <CountChip
            count={brands.length}
            on={!chosen}
            onClick={() => void setParams({ category: null })}
          >
            {t("brands.everyone")}
          </CountChip>
          {[...departments].map(([slug, { name, count }]) => (
            <CountChip
              key={slug}
              count={count}
              on={slug === category}
              onClick={() => void setParams({ category: slug })}
            >
              {name}
            </CountChip>
          ))}
        </div>
        <div>
          {letters.length > 0 && (
            <nav
              aria-label={t("brands.letters")}
              className={`${ROW} bg-background border-border md:below-header-0 sticky top-[calc(57px+env(safe-area-inset-top))] z-10 border-b py-2`}
            >
              <ul className="relative flex gap-0.5">
                <AnimatePresence initial={false} mode="popLayout">
                  {letters.map(([letter]) => (
                    <Moving key={letter}>
                      <a
                        href={`#letter-${letter}`}
                        onClick={(event) => {
                          event.preventDefault();
                          jump(letter);
                        }}
                        className="hover:bg-muted focus-visible:ring-ring relative grid size-9 place-items-center rounded-lg text-[13px] font-semibold transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset md:size-8"
                      >
                        <Ripple />
                        {letter}
                      </a>
                    </Moving>
                  ))}
                </AnimatePresence>
              </ul>
            </nav>
          )}
          <Glide on={hits.map((b) => b.slug).join()}>
            {letters.map(([letter, own]) => (
              <section
                key={letter}
                id={`letter-${letter}`}
                tabIndex={-1}
                aria-label={letter}
                className={LETTER_SECTION}
              >
                <p
                  aria-hidden
                  className="font-display mb-1 text-[22px] leading-none font-extrabold md:text-[32px]"
                >
                  {letter}
                </p>
                <ul className={CARDS}>
                  {own.map((brand) => (
                    <li
                      key={brand.slug}
                      className="max-md:border-border max-md:not-last:border-b"
                    >
                      <BrandCard brand={brand} />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            {letters.length === 0 && (
              <EmptyState
                icon={Tag01Icon}
                title={t("brands.noMatch")}
                description={t("brands.noMatchText")}
                action={
                  <Button
                    onClick={() => void setParams({ q: null, category: null })}
                  >
                    {t("brands.showAll")}
                  </Button>
                }
              />
            )}
          </Glide>
        </div>
      </section>
    </div>
  );
}

/** Names in a row: "Phones, Laptops". */
function useListed() {
  const comma = dirOf(useLocale() as Locale) === "rtl" ? "، " : ", ";
  return (names: string[]) => names.join(comma);
}

/** Its main kinds of product. Men's and women's shoes are both "Shoes". */
const kindsOf = ({ categories }: Brand) =>
  [...new Map(categories.map((c) => [c.shortName, c])).keys()]
    .slice(0, 3)
    .map((name) => categories.find((c) => c.shortName === name)!);

function TopCard({ brand }: { brand: Brand }) {
  const t = useT();
  const listed = useListed();
  const kinds = kindsOf(brand);
  return (
    <Link
      href={`/brands/${brand.slug}`}
      className={`${TOP_CARD} group border-border bg-background hover:border-badge-border focus-visible:ring-ring relative flex flex-1 flex-col gap-3 border p-3.5 transition-[border-color,box-shadow] duration-250 outline-none hover:shadow-[0_8px_22px_-12px_rgb(15_16_18/0.28)] focus-visible:ring-2 focus-visible:ring-inset motion-reduce:transition-none md:p-[18px]`}
    >
      <Ripple />
      <span className="flex items-center gap-3">
        {/* As tall as the name and the line under it. */}
        <BrandLogo brand={brand} size={[48, 52.5]} />
        <span className="flex min-w-0 flex-col gap-1">
          <span className="font-display truncate text-[22px] leading-[1.15] font-extrabold md:text-[26px] ltr:tracking-[-0.035em]">
            {brand.name}
          </span>
          <span className="text-muted-foreground truncate text-[13px]">
            {listed(kinds.map((c) => c.shortName))}
          </span>
        </span>
      </span>
      <span className="flex gap-1.5">
        {kinds.map(({ slug, icon, image }) => (
          <span
            key={slug}
            className="bg-muted text-ink-hover group-hover:bg-border grid h-16 min-w-0 flex-1 place-items-center rounded-[10px] transition-colors duration-200 md:h-[87px]"
          >
            {image ? (
              <Image
                src={image}
                alt=""
                width={240}
                height={240}
                draggable={false}
                className="size-full object-contain p-2"
              />
            ) : (
              <CategoryIcon name={icon} size={26} />
            )}
          </span>
        ))}
      </span>
      <span className="text-muted-foreground mt-auto flex items-center gap-2 text-xs whitespace-nowrap">
        <span className="min-w-0 truncate">
          <Products count={brand.productCount} />
          {" · "}
          {t.rich("brands.stores", {
            count: brand.storeCount,
            n: () => <AnimatedNumber value={brand.storeCount} />,
          })}
        </span>
        <span className="text-link group-hover:text-link-hover ms-auto inline-flex items-center gap-0.5 text-[13px] font-semibold transition-colors duration-200">
          {t("brands.shop")}
          <Icon
            icon={ArrowRight01Icon}
            size={14}
            flip
            className="transition-transform duration-300 group-hover:translate-x-[3px] motion-reduce:transition-none rtl:group-hover:-translate-x-[3px]"
          />
        </span>
      </span>
    </Link>
  );
}

const Products = ({ count }: { count: number }) =>
  useT("home").rich("products", {
    count,
    n: () => <AnimatedNumber value={count} />,
  });

/** A card on desktop, a row on phones. */
function BrandCard({ brand }: { brand: Brand }) {
  const t = useT("filters");
  const listed = useListed();
  return (
    <Link
      href={`/brands/${brand.slug}`}
      className="md:border-border md:hover:border-badge-border md:hover:bg-muted/60 focus-visible:ring-ring relative flex h-full min-h-15 items-center gap-3 rounded-xl py-2 transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset md:border md:px-3.5 md:py-3"
    >
      <Ripple />
      {/* As tall as the two lines beside it. */}
      <BrandLogo brand={brand} size={[41, 42]} />
      <span className="flex min-w-0 flex-1 flex-col gap-[3px] md:gap-1">
        <span className="flex min-h-[22px] items-center gap-2 text-[15px] font-semibold">
          <span className="min-w-0 truncate">{brand.name}</span>
          {brand.hasDeals && (
            <span className="border-brand/25 text-link before:bg-brand inline-flex h-[22px] shrink-0 items-center gap-1.5 rounded-full border px-2 text-[11px] leading-none font-medium before:size-[5px] before:rounded-full md:ms-auto">
              {t("onSale")}
            </span>
          )}
        </span>
        <span className="text-faint truncate text-xs">
          {listed(brand.departments.slice(0, 2).map((d) => d.name))}
          {" · "}
          <Products count={brand.productCount} />
        </span>
      </span>
      <Icon
        icon={ArrowRight01Icon}
        size={16}
        flip
        className="text-faint shrink-0 md:hidden"
      />
    </Link>
  );
}

function IndexSkeleton() {
  const t = useT("brands");
  return (
    <div className="flex flex-col md:gap-[18px]">
      <p role="status" className="sr-only">
        {t("loading")}
      </p>
      <Title
        search={
          <Skeleton className="h-11 rounded-lg md:h-[38px] md:w-80 md:shrink-0" />
        }
      />
      <div aria-hidden>
        <div className={BAND} />
        <div className={`${SECTION} md:pb-5`}>
          <Skeleton className="h-6 w-32 md:h-7" />
          <div className={TOP}>
            {Array.from({ length: 8 }, (_, i) => (
              <div
                key={i}
                className={`${TOP_CARD} border-border flex flex-col gap-3 border p-3.5 md:p-[18px]`}
              >
                <div className="flex items-center gap-3">
                  <Skeleton className="h-12 w-[65px] shrink-0 rounded-[13px] md:h-[52.5px] md:w-[71px] md:rounded-[15px]" />
                  <div className="flex flex-col gap-1">
                    <Skeleton className="h-[25px] w-24 md:h-[30px]" />
                    <Skeleton className="h-4 w-36" />
                  </div>
                </div>
                <div className="flex gap-1.5">
                  {Array.from({ length: 3 }, (_, j) => (
                    <Skeleton
                      key={j}
                      className="h-16 flex-1 rounded-[10px] md:h-[87px]"
                    />
                  ))}
                </div>
                <Skeleton className="h-5 w-full" />
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className={BAND} />
      <div aria-hidden className={SECTION}>
        <Skeleton className="h-6 w-32 md:h-7" />
        <div className="flex gap-2 overflow-hidden">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-9 w-28 shrink-0 rounded-full" />
          ))}
        </div>
        <div className={CARDS}>
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-[70px] rounded-xl max-md:mb-2" />
          ))}
        </div>
      </div>
    </div>
  );
}
