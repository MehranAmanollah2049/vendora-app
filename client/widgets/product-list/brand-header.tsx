"use client";

import {
  DiscountTag01Icon,
  PackageIcon,
  Share08Icon,
  StarIcon,
  Store01Icon,
} from "@hugeicons/core-free-icons";
import type { ReactNode } from "react";
import { toast } from "sonner";

import { AnimatedNumber } from "~/components/animated-number";
import { CountChip } from "~/components/count-chip";
import { useHydrated } from "~/hooks/use-hydrated";
import { useT } from "~/i18n/use-t";
import type { BrandDetail } from "~/modules/brands/types";
import { Button } from "~/ui/button";
import { Icon, type IconSvgElement } from "~/ui/icon";
import { Skeleton } from "~/ui/skeleton";

const ONE_DECIMAL = { minimumFractionDigits: 1, maximumFractionDigits: 1 };
const FRAME = "flex flex-col gap-3.5 md:gap-[22px]";
/** On phones, rows that scroll sideways to the screen's edges. `relative`:
 * they hold their screen-reader text, which would widen the page. */
const ROW =
  "relative flex gap-2 max-md:-mx-4 max-md:[scrollbar-width:none] max-md:overflow-x-auto max-md:px-4";
const TILES = `${ROW} max-md:snap-x max-md:snap-mandatory max-md:scroll-px-4 md:grid md:grid-cols-4 md:gap-3`;
const TILE =
  "rounded-[14px] max-md:w-[140px] max-md:shrink-0 max-md:snap-start";

/** What a brand is and sells, above its product list (PRD §12.13, boards
 * `BrandPage` and `MobileBrandPage`). */
export function BrandHeader({
  brand,
  category,
  onCategory,
}: {
  brand: BrandDetail;
  /** The one the list is filtered by. */
  category: string | null;
  onCategory: (slug: string | null) => void;
}) {
  const t = useT();
  const { name, description, rating, categories } = brand;
  return (
    <section aria-label={name} className={FRAME}>
      <div className="flex items-end gap-3 md:items-start md:gap-6">
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <h1 className="text-[40px] leading-[.95] font-extrabold wrap-break-word md:text-[56px] ltr:tracking-[-0.045em] rtl:leading-[1.15]">
            {name}
          </h1>
          {description && (
            <About className="max-md:hidden">{description}</About>
          )}
        </div>
        <ShareButton name={name} />
      </div>
      {description && <About className="md:hidden">{description}</About>}
      <dl className={TILES}>
        <Fact
          icon={PackageIcon}
          label={t("shell.products")}
          note={t("brands.inCategories", { count: categories.length })}
        >
          <AnimatedNumber value={brand.productCount} />
        </Fact>
        <Fact
          icon={Store01Icon}
          label={t("shell.stores")}
          note={t("brands.sell", { name })}
        >
          <AnimatedNumber value={brand.storeCount} />
        </Fact>
        <Fact
          icon={StarIcon}
          label={t("brands.rating")}
          note={
            rating.count > 0
              ? t.rich("store.ratings", {
                  count: rating.count,
                  n: () => <AnimatedNumber value={rating.count} />,
                })
              : t("store.noRatings")
          }
        >
          {rating.count > 0 ? (
            <AnimatedNumber value={rating.avg} options={ONE_DECIMAL} />
          ) : (
            t("store.new")
          )}
        </Fact>
        <Fact
          icon={DiscountTag01Icon}
          label={t("filters.onSale")}
          note={t("brands.deals")}
        >
          <AnimatedNumber value={brand.dealCount} />
        </Fact>
      </dl>
      {categories.length > 1 && (
        <div
          role="group"
          aria-label={t("shell.categories")}
          // Room for the focus ring.
          className={`${ROW} -my-1 py-1 md:flex-wrap`}
        >
          {categories.map(({ slug, name, productCount }) => (
            <CountChip
              key={slug}
              count={productCount}
              on={slug === category}
              onClick={() => onCategory(slug === category ? null : slug)}
            >
              {name}
            </CountChip>
          ))}
        </div>
      )}
    </section>
  );
}

const About = ({
  className,
  children,
}: {
  className: string;
  children: string;
}) => (
  <p
    className={`${className} text-ink-hover max-w-[640px] text-sm leading-[1.55] md:text-[15px]`}
  >
    {children}
  </p>
);

function Fact({
  icon,
  label,
  note,
  children,
}: {
  icon: IconSvgElement;
  label: string;
  note: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      className={`${TILE} bg-muted flex min-w-0 flex-col gap-1.5 px-4 pt-3.5 pb-[15px]`}
    >
      <dt className="text-muted-foreground flex items-center gap-1.5 text-xs md:text-[13px]">
        <Icon icon={icon} size={15} className="text-faint shrink-0" />
        {label}
      </dt>
      <dd className="font-display text-xl leading-[1.1] font-bold md:text-2xl ltr:tracking-[-0.02em]">
        {children}
      </dd>
      <dd className="text-muted-foreground truncate text-xs md:text-[13px]">
        {note}
      </dd>
    </div>
  );
}

function ShareButton({ name }: { name: string }) {
  const t = useT("brands");
  const hydrated = useHydrated();
  const share = async () => {
    // The brand itself, without the filters.
    const url = window.location.origin + window.location.pathname;
    if ("share" in navigator) {
      // It also fails when the visitor closes it.
      await navigator.share({ title: name, url }).catch(() => undefined);
      return;
    }
    try {
      await (navigator as Navigator).clipboard.writeText(url);
      toast.success(t("copied"));
    } catch {
      toast.error(t("copyFailed"));
    }
  };
  return (
    <Button
      variant="secondary"
      disabled={!hydrated}
      aria-label={t("share")}
      onClick={() => void share()}
      className="size-10 px-0 before:absolute before:-inset-0.5"
    >
      <Icon icon={Share08Icon} size={18} />
    </Button>
  );
}

export function BrandHeaderSkeleton() {
  return (
    <div aria-hidden className={FRAME}>
      <div className="flex flex-col gap-3">
        <Skeleton className="h-[38px] w-40 md:h-[53px] md:w-60" />
        <Skeleton className="h-[22px] w-full max-w-[480px]" />
      </div>
      <div className={TILES}>
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className={`${TILE} h-[98px] md:h-[107px]`} />
        ))}
      </div>
      <div className="flex gap-2 overflow-hidden">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-9 w-32 shrink-0 rounded-full" />
        ))}
      </div>
    </div>
  );
}
