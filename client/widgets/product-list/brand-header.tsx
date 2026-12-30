"use client";

import {
  DiscountTag01Icon,
  PackageIcon,
  StarIcon,
  Store01Icon,
} from "@hugeicons/core-free-icons";
import { AnimatedNumber } from "~/components/animated-number";
import { compact } from "~/lib/numbers";
import { CountChip } from "~/components/count-chip";
import { Fact, FACT, FACTS } from "~/components/fact";
import { ShareButton } from "~/components/share-button";
import { useLocale } from "next-intl";

import { dirOf, type Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { BrandLogo } from "~/modules/brands/components/brand-logo";
import type { BrandDetail } from "~/modules/brands/types";
import { Skeleton } from "~/ui/skeleton";

const ONE_DECIMAL = { minimumFractionDigits: 1, maximumFractionDigits: 1 };
const FRAME = "flex flex-col gap-3.5 md:gap-[22px]";
/** On phones, rows that scroll sideways to the screen's edges. `relative`:
 * they hold their screen-reader text, which would widen the page. */
const ROW =
  "relative flex gap-2 max-md:-mx-4 max-md:[scrollbar-width:none] max-md:overflow-x-auto max-md:px-4";
const TILES = `${FACTS} md:grid-cols-4`;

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
      <div className="flex items-center gap-3 md:items-start md:gap-6">
        <BrandLogo brand={brand} size={useLogoSize()} />
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <h1 className="text-[40px] leading-[.95] font-extrabold wrap-break-word md:text-[56px] ltr:tracking-[-0.045em] rtl:leading-[1.15]">
            {name}
          </h1>
          {description && (
            <About className="max-md:hidden">{description}</About>
          )}
        </div>
        <ShareButton name={name} label={t("brands.share")} />
      </div>
      {description && <About className="md:hidden">{description}</About>}
      <dl className={TILES}>
        <Fact
          icon={PackageIcon}
          label={t("shell.products")}
          note={t("brands.inCategories", { count: categories.length })}
        >
          <AnimatedNumber
            value={brand.productCount}
            options={compact(brand.productCount, 1000)}
          />
        </Fact>
        <Fact
          icon={Store01Icon}
          label={t("shell.stores")}
          note={t("brands.sell", { name })}
        >
          <AnimatedNumber
            value={brand.storeCount}
            options={compact(brand.storeCount, 1000)}
          />
        </Fact>
        <Fact
          icon={StarIcon}
          label={t("brands.rating")}
          note={
            rating.count > 0
              ? t.rich("store.ratings", {
                  count: rating.count,
                  n: () => (
                    <AnimatedNumber
                      value={rating.count}
                      options={compact(rating.count, 1000)}
                    />
                  ),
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
          <AnimatedNumber
            value={brand.dealCount}
            options={compact(brand.dealCount, 1000)}
          />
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

/** The logo tile is as tall as the text beside it: the name on phones, the
 * name, the 12px gap and one line of the about text on desktop. The name's
 * line is 0.95 of its size, 1.15 in RTL. */
function useLogoSize(): [number, number] {
  const lead = dirOf(useLocale() as Locale) === "rtl" ? 1.15 : 0.95;
  return [40 * lead, 56 * lead + 12 + 15 * 1.55];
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

export function BrandHeaderSkeleton() {
  const [phone, desktop] = useLogoSize();
  const tile = (h: number) => ({
    width: h * 1.35,
    height: h,
    borderRadius: h * 0.28,
  });
  return (
    <div aria-hidden className={FRAME}>
      <div className="flex items-center gap-3 md:items-start md:gap-6">
        <span className="flex md:hidden">
          <Skeleton style={tile(phone)} className="shrink-0" />
        </span>
        <span className="hidden md:flex">
          <Skeleton style={tile(desktop)} className="shrink-0" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <Skeleton className="h-[38px] w-40 md:h-[53px] md:w-60" />
          <Skeleton className="h-[22px] w-full max-w-[480px] max-md:hidden" />
        </div>
      </div>
      <Skeleton className="h-[22px] w-full max-w-[480px] md:hidden" />
      <div className={TILES}>
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className={`${FACT} h-[98px] md:h-[107px]`} />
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
