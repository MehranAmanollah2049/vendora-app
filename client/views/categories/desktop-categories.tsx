"use client";

import { ArrowRight01Icon, FlashIcon } from "@hugeicons/core-free-icons";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { Breadcrumb } from "~/components/breadcrumb";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { CategoryIcon } from "~/modules/categories/components/category-icon";
import { CategoryTree } from "~/modules/categories/components/category-tree";
import { BrandPills } from "~/modules/categories/components/top-brands";
import type { Category, TopCategory } from "~/modules/categories/types";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";

const FRAME =
  "grid grid-cols-[184px_minmax(0,1fr)] items-start gap-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-10";
const RAIL =
  "sticky top-6 flex max-h-[calc(100dvh-48px)] flex-col gap-0.5 overflow-y-auto [scrollbar-width:none]";
const SECTION =
  "border-border flex scroll-mt-6 flex-col gap-5 outline-none not-first:border-t not-first:pt-10";
const TILES =
  "grid grid-cols-[repeat(auto-fit,minmax(112px,1fr))] gap-4 lg:grid-cols-[repeat(var(--columns),minmax(0,1fr))]";

/** As wide as the row, so a short one leaves no hole; at most 5 in a row. */
const columns = (tiles: number) =>
  ({ "--columns": Math.min(Math.max(tiles, 2), 5) }) as React.CSSProperties;

/** Every category on one page (PRD §12.14, board `Categories`). */
export function DesktopCategories() {
  const t = useT("shell");
  return (
    <div className="mx-auto flex w-full max-w-[1320px] flex-col gap-[18px] px-6 pt-[18px] pb-16 max-md:hidden">
      <Breadcrumb page={t("categories")} />
      <h1 className="mb-1.5 text-[28px] leading-9 font-bold tracking-[-0.03em]">
        {t("categories")}
      </h1>
      <CategoryTree skeleton={<DesktopSkeleton />}>
        {(tree) => <Overview tree={tree} />}
      </CategoryTree>
    </div>
  );
}

/** The section being read: the last one whose top has passed the upper third
 * of the screen. A pick from the list holds until its scroll has ended, so
 * the last sections, which can't reach the top, light up too. */
function useCurrentSection(tree: TopCategory[]) {
  const [current, setCurrent] = useState(tree[0]!.slug);
  const sections = useRef(new Map<string, HTMLElement>());
  const picked = useRef(false);

  useEffect(() => {
    let ended: ReturnType<typeof setTimeout>;
    const onScroll = () => {
      if (picked.current) {
        clearTimeout(ended);
        ended = setTimeout(() => (picked.current = false), 150);
        return;
      }
      const line = window.innerHeight / 3;
      const passed = tree.filter(
        ({ slug }) =>
          (sections.current.get(slug)?.getBoundingClientRect().top ??
            Infinity) <= line,
      );
      setCurrent((passed.at(-1) ?? tree[0]!).slug);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      clearTimeout(ended);
      window.removeEventListener("scroll", onScroll);
    };
  }, [tree]);

  const pick = (slug: string) => {
    const section = sections.current.get(slug)!;
    const before = window.scrollY;
    setCurrent(slug);
    section.focus({ preventScroll: true });
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    // Already there: no scroll will come to end the hold.
    const top = section.getBoundingClientRect().top + before - 24;
    const end = document.documentElement.scrollHeight - window.innerHeight;
    picked.current = Math.abs(Math.min(Math.max(top, 0), end) - before) >= 1;
    section.scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
  };

  return { current, pick, sections };
}

function Overview({ tree }: { tree: TopCategory[] }) {
  const t = useT("shell");
  const { current, pick, sections } = useCurrentSection(tree);
  return (
    <div className={FRAME}>
      <nav aria-label={t("categories")} className={RAIL}>
        {tree.map(({ slug, shortName, icon, productCount }) => (
          <button
            key={slug}
            type="button"
            aria-current={slug === current || undefined}
            onClick={() => pick(slug)}
            className="group/row text-muted-foreground hover:bg-muted hover:text-foreground aria-current:bg-muted aria-current:text-foreground focus-visible:ring-ring relative flex h-11 shrink-0 items-center gap-3 rounded-lg px-3 text-start text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset"
          >
            <Ripple />
            <CategoryIcon
              name={icon}
              size={20}
              className="group-aria-current/row:text-brand shrink-0 transition-colors duration-200"
            />
            <span className="min-w-0 flex-1 truncate">{shortName}</span>
            <AnimatedNumber
              value={productCount}
              className="text-muted-foreground text-xs font-normal"
            />
          </button>
        ))}
      </nav>
      <div className="flex min-w-0 flex-col gap-10">
        {tree.map((category) => (
          <section
            key={category.slug}
            ref={(node) => {
              if (node) sections.current.set(category.slug, node);
              else sections.current.delete(category.slug);
            }}
            tabIndex={-1}
            aria-labelledby={`category-${category.slug}`}
            className={SECTION}
          >
            <Content category={category} />
          </section>
        ))}
      </div>
    </div>
  );
}

function Content({ category }: { category: TopCategory }) {
  const t = useT("categories");
  const { slug, shortName, productCount, maxDiscount, brands } = category;
  const groups = category.children.filter((c) => c.children.length > 0);
  const leaves = category.children.filter((c) => c.children.length === 0);
  // Pairs of short groups stand side by side.
  const paired =
    leaves.length === 0 &&
    groups.length % 2 === 0 &&
    groups.every((g) => g.children.length <= 2);
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h2
          id={`category-${slug}`}
          className="text-2xl leading-8 font-bold tracking-[-0.02em]"
        >
          {shortName}
        </h2>
        {maxDiscount > 0 && (
          <Link
            href="/deals"
            className="bg-brand-soft text-link hover:bg-brand/15 focus-visible:ring-ring relative flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-semibold transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
          >
            <Ripple />
            <Icon icon={FlashIcon} size={14} />
            <span>
              {t.rich("sale", {
                n: () => <AnimatedNumber value={maxDiscount} />,
              })}
            </span>
          </Link>
        )}
        <Link
          href={`/categories/${slug}`}
          className="group text-link hover:text-link-hover focus-visible:ring-ring ms-auto inline-flex h-8 items-center gap-0.5 rounded-sm text-sm font-semibold transition-colors duration-200 outline-none focus-visible:ring-2"
        >
          <span>
            {t.rich("allProducts", {
              count: productCount,
              n: () => <AnimatedNumber value={productCount} />,
            })}
          </span>
          <Icon
            icon={ArrowRight01Icon}
            size={16}
            flip
            className="transition-transform duration-300 group-hover:translate-x-[3px] rtl:group-hover:-translate-x-[3px]"
          />
        </Link>
      </div>
      {category.children.length > 0 && (
        <div className={`grid gap-x-4 gap-y-6 ${paired ? "grid-cols-2" : ""}`}>
          {groups.map((group) => (
            <div key={group.slug} className="flex min-w-0 flex-col gap-3">
              <div className="flex items-center justify-between gap-3">
                <h3 className="min-w-0 truncate font-sans text-sm font-semibold">
                  {group.name}
                </h3>
                <Link
                  href={`/categories/${group.slug}`}
                  className="text-muted-foreground hover:text-foreground focus-visible:ring-ring shrink-0 rounded-sm text-[13px] font-medium transition-colors duration-200 outline-none focus-visible:ring-2"
                >
                  {t("seeAll")}
                  <span className="sr-only">: {group.name}</span>
                </Link>
              </div>
              <Tiles items={group.children} />
            </div>
          ))}
          {leaves.length > 0 && (
            <div className="flex min-w-0 flex-col gap-3">
              {groups.length > 0 && (
                <h3 className="font-sans text-sm font-semibold">
                  {t("more", { name: shortName })}
                </h3>
              )}
              <Tiles items={leaves} />
            </div>
          )}
        </div>
      )}
      {brands.length > 0 && (
        <div className="flex items-center gap-4">
          <h3 className="shrink-0 font-sans text-sm font-semibold">
            {t("topBrands")}
          </h3>
          <BrandPills brands={brands} />
        </div>
      )}
    </>
  );
}

function Tiles({ items }: { items: Category[] }) {
  const t = useT("home");
  return (
    <ul className={TILES} style={columns(items.length)}>
      {items.map(({ slug, shortName, icon, image, productCount }) => (
        <li key={slug}>
          <Link
            href={`/categories/${slug}`}
            className="group/tile focus-visible:ring-ring flex flex-col rounded-[14px] outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
          >
            <span className="bg-muted group-hover/tile:bg-border relative mb-2.5 grid h-39 place-items-center rounded-[14px] transition-colors duration-200">
              <Ripple />
              {image ? (
                <Image
                  src={image}
                  alt=""
                  width={124}
                  height={124}
                  className="size-31 max-w-[84%] object-contain transition-[scale] duration-300 group-hover/tile:scale-105 motion-reduce:scale-none motion-reduce:transition-none"
                />
              ) : (
                <CategoryIcon name={icon} size={40} className="text-faint" />
              )}
            </span>
            <span className="truncate text-sm leading-5 font-semibold">
              {shortName}
            </span>
            <span className="text-muted-foreground text-xs leading-[18px]">
              {t.rich("products", {
                count: productCount,
                n: () => <AnimatedNumber value={productCount} />,
              })}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function DesktopSkeleton() {
  return (
    <div className={FRAME}>
      <div className={RAIL}>
        {Array.from({ length: 7 }, (_, i) => (
          <Skeleton key={i} className="h-11 shrink-0 rounded-lg" />
        ))}
      </div>
      <div className="flex min-w-0 flex-col gap-10">
        {[3, 4].map((tiles) => (
          <div key={tiles} className={SECTION}>
            <div className="flex h-8 items-center justify-between">
              <Skeleton className="h-6 w-40" />
              <Skeleton className="h-4 w-28" />
            </div>
            <div className={TILES} style={columns(tiles)}>
              {Array.from({ length: tiles }, (_, i) => (
                <div key={i} className="flex flex-col">
                  <Skeleton className="mb-2.5 h-39 rounded-[14px]" />
                  <Skeleton className="my-0.5 h-4 w-20" />
                  <Skeleton className="my-0.5 h-3.5 w-16" />
                </div>
              ))}
            </div>
            <Skeleton className="h-9 w-80 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
