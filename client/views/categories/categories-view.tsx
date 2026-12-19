"use client";

import { ArrowRight01Icon, FlashIcon } from "@hugeicons/core-free-icons";
import { useQueryState } from "nuqs";
import { Suspense, useEffect } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { Swap } from "~/components/swap";
import { useMediaQuery } from "~/hooks/use-media-query";
import { Link, useRouter } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { CategoryIcon } from "~/modules/categories/components/category-icon";
import { CategoryTree } from "~/modules/categories/components/category-tree";
import { TopBrands } from "~/modules/categories/components/top-brands";
import type { Category, TopCategory } from "~/modules/categories/types";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/ui/tabs";
import { SearchForm } from "~/widgets/site-header/search-form";

// On phones the rail and the content run down behind the floating tab bar,
// so they take back the room the store layout leaves for it.
const FRAME =
  "flex items-stretch -mb-[calc(108px+env(safe-area-inset-bottom))]";
const RAIL =
  "bg-muted flex w-[92px] shrink-0 flex-col self-start overflow-hidden rounded-ss-[14px] sticky top-[calc(57px+env(safe-area-inset-top))] h-[calc(100dvh-57px-env(safe-area-inset-top))] overflow-y-auto pb-24 [scrollbar-width:none]";
const PANEL =
  "min-w-0 flex-1 px-4 pt-1 pb-[calc(108px+env(safe-area-inset-bottom))]";
const TILES = "grid grid-cols-3 gap-x-2 gap-y-3";

/** The phone Categories tab (PRD §12.14, board `MobileCategories`). Wider
 * screens have the mega menu instead, so there it opens the product list. */
export function CategoriesView() {
  const t = useT("shell");
  const router = useRouter();
  const wide = useMediaQuery("(min-width: 768px)");
  useEffect(() => {
    if (wide) router.replace("/products");
  }, [wide, router]);
  return (
    <div className="flex flex-1 flex-col md:hidden">
      <div className="bg-background border-border sticky top-0 z-30 border-b px-4 pt-[env(safe-area-inset-top)]">
        <h1 className="flex h-14 items-center text-xl font-bold">
          {t("categories")}
        </h1>
      </div>
      <SearchForm className="mx-4 my-3 h-11 shrink-0 gap-2 rounded-lg px-3 text-base [&_input]:placeholder:text-sm" />
      {/* The chosen category is in the URL, which the static page can't know. */}
      <Suspense fallback={<BrowserSkeleton />}>
        <CategoryTree skeleton={<BrowserSkeleton />}>
          {(tree) => <Browser tree={tree} />}
        </CategoryTree>
      </Suspense>
    </div>
  );
}

function Browser({ tree }: { tree: TopCategory[] }) {
  const t = useT("shell");
  // In the URL, so coming back from a list finds the same category open.
  const [slug, setSlug] = useQueryState("category");
  const category = tree.find((c) => c.slug === slug) ?? tree[0]!;
  return (
    <Tabs
      orientation="vertical"
      value={category.slug}
      onValueChange={(next: string) => {
        void setSlug(next);
        const reduce = window.matchMedia(
          "(prefers-reduced-motion: reduce)",
        ).matches;
        window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
      }}
      className={FRAME}
    >
      <TabsList aria-label={t("categories")} className={RAIL}>
        {tree.map(({ slug, shortName, icon }) => (
          <TabsTrigger
            key={slug}
            value={slug}
            className="group/tab text-muted-foreground data-active:bg-background data-active:text-foreground focus-visible:ring-ring before:bg-brand relative flex min-h-[76px] shrink-0 flex-col items-center justify-center gap-1.5 px-1.5 py-3 text-center text-xs leading-[1.25] font-medium transition-colors duration-200 outline-none before:absolute before:inset-y-3.5 before:start-0 before:w-[3px] before:scale-y-0 before:rounded-e-[3px] before:transition-transform before:duration-300 focus-visible:ring-2 focus-visible:ring-inset data-active:before:scale-y-100 motion-reduce:before:transition-none"
          >
            <Ripple />
            <CategoryIcon
              name={icon}
              size={24}
              className="text-faint group-data-active/tab:text-brand transition-[color,scale] duration-250 group-data-active/tab:scale-[1.08] motion-reduce:transition-none"
            />
            {shortName}
          </TabsTrigger>
        ))}
      </TabsList>
      {/* One panel for every tab, so the old content is still there to fade. */}
      <TabsContent
        value={category.slug}
        tabIndex={-1}
        className={`${PANEL} outline-none`}
      >
        <Swap id={category.slug} className="flex flex-col gap-6">
          <Content category={category} />
        </Swap>
      </TabsContent>
    </Tabs>
  );
}

function Content({ category }: { category: TopCategory }) {
  const t = useT();
  const groups = category.children.filter((c) => c.children.length > 0);
  const leaves = category.children.filter((c) => c.children.length === 0);
  const href = `/categories/${category.slug}`;
  return (
    <>
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <h2 className="min-w-0 flex-1 truncate text-lg font-bold tracking-[-0.01em]">
            {category.shortName}
          </h2>
          <Link
            href={href}
            className="text-link focus-visible:ring-ring inline-flex min-h-11 shrink-0 items-center gap-0.5 rounded-sm text-[13px] font-semibold outline-none focus-visible:ring-2"
          >
            <span>
              {t.rich("categories.all", {
                n: () => <AnimatedNumber value={category.productCount} />,
              })}
            </span>
            <Icon icon={ArrowRight01Icon} size={16} flip />
          </Link>
        </div>
        {category.maxDiscount > 0 && (
          <Link
            href="/deals"
            className="border-brand/20 bg-brand-soft/60 focus-visible:ring-ring relative flex items-center gap-3 rounded-[14px] border p-3 outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
          >
            <Ripple />
            <span className="bg-brand text-brand-foreground grid size-9 shrink-0 place-items-center rounded-lg">
              <Icon icon={FlashIcon} size={18} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-sm leading-5 font-semibold">
                {t("shell.deals")}
              </span>
              <span className="text-muted-foreground text-xs leading-[1.4]">
                {t.rich("categories.deal", {
                  name: category.shortName,
                  n: () => <AnimatedNumber value={category.maxDiscount} />,
                })}
              </span>
            </span>
            <Icon
              icon={ArrowRight01Icon}
              size={16}
              flip
              className="text-link"
            />
          </Link>
        )}
      </div>
      {groups.map((group) => (
        <Group
          key={group.slug}
          title={group.name}
          href={`/categories/${group.slug}`}
          items={group.children}
        />
      ))}
      {leaves.length > 0 && (
        <Group
          title={
            groups.length > 0
              ? t("categories.more", { name: category.shortName })
              : category.name
          }
          href={href}
          items={leaves}
        />
      )}
      <TopBrands category={category} />
    </>
  );
}

/** A title and its subcategories as icon tiles. */
function Group({
  title,
  href,
  items,
}: {
  title: string;
  href: string;
  items: Category[];
}) {
  const t = useT("categories");
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="min-w-0 font-sans text-sm font-semibold">{title}</h3>
        <Link
          href={href}
          className="text-muted-foreground focus-visible:ring-ring relative inline-flex min-h-8 shrink-0 items-center rounded-sm text-[13px] font-medium outline-none before:absolute before:-inset-x-2 before:-inset-y-1.5 focus-visible:ring-2"
        >
          {t("seeAll")}
          <span className="sr-only">: {title}</span>
        </Link>
      </div>
      <ul className={TILES}>
        {items.map(({ slug, shortName, icon, productCount }) => (
          <li key={slug}>
            <Link
              href={`/categories/${slug}`}
              className="focus-visible:ring-ring flex flex-col items-center gap-2 rounded-[14px] text-center text-xs leading-[1.3] font-medium outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
            >
              <span className="bg-muted text-ink-hover relative grid aspect-square w-full place-items-center rounded-[14px]">
                <Ripple />
                <CategoryIcon name={icon} size={30} />
              </span>
              {shortName}
              <AnimatedNumber
                value={productCount}
                className="text-faint text-[11px]"
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function BrowserSkeleton() {
  return (
    <div className={FRAME}>
      <div className={RAIL}>
        {Array.from({ length: 7 }, (_, i) => (
          <div
            key={i}
            className="flex min-h-[76px] shrink-0 flex-col items-center justify-center gap-2"
          >
            <Skeleton className="bg-border size-6 rounded-lg" />
            <Skeleton className="h-3 w-14" />
          </div>
        ))}
      </div>
      <div className={`${PANEL} flex flex-col gap-6`}>
        <div className="flex flex-col gap-3">
          <div className="flex h-11 items-center justify-between">
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-4 w-14" />
          </div>
          <Skeleton className="h-[64px] rounded-[14px]" />
        </div>
        {[3, 5].map((tiles) => (
          <div key={tiles} className="flex flex-col gap-3">
            <div className="flex h-8 items-center">
              <Skeleton className="h-4 w-36" />
            </div>
            <div className={TILES}>
              {Array.from({ length: tiles }, (_, i) => (
                <div key={i} className="flex flex-col items-center gap-2">
                  <Skeleton className="aspect-square w-full rounded-[14px]" />
                  <Skeleton className="h-3 w-12" />
                  <Skeleton className="h-3 w-6" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
