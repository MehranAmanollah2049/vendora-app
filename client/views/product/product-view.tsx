"use client";

import {
  AiMagicIcon,
  ChartLineData02Icon,
  StarIcon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import { useQueryStates } from "nuqs";
import { type ReactNode, useState } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { Breadcrumb } from "~/components/breadcrumb";
import { Collapse } from "~/components/collapse";
import { ShareButton } from "~/components/share-button";
import { useSlider } from "~/components/slider";
import { Link } from "~/i18n/navigation";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatNumber, localizeDigits } from "~/lib/numbers";
import { cn } from "~/lib/utils";
import { SaveButton } from "~/modules/lists/components/save-button";
import { CompareButton } from "~/modules/products/components/compare-button";
import { choiceOf, choiceParsers } from "~/modules/products/choice";
import { useLiveDeals } from "~/modules/products/live-deals";
import { ProductStrip } from "~/modules/products/components/product-strip";
import { useCountView, useProduct } from "~/modules/products/queries";
import type {
  ProductCardData,
  ProductDetail,
  ProductOffer,
  ProductVariant,
} from "~/modules/products/types";
import { useRecordVisit } from "~/modules/visits/queries";
import { buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import { BackButton } from "~/widgets/phone-bars/back-button";
import { NARROW } from "~/widgets/phone-bars/language-and-bell";
import { PageActions } from "~/widgets/phone-bars/page-actions";
import {
  BuyBar,
  BuyBarSkeleton,
  BuyBox,
  BuyBoxSkeleton,
  SellerRow,
  SummaryBox,
} from "~/widgets/product-page/buy-box";
import { Description, Specifications } from "~/widgets/product-page/details";
import { Gallery } from "~/widgets/product-page/gallery";
import { KeyFeatures } from "~/widgets/product-page/key-features";
import {
  BUY_BOX_ID,
  DealTimer,
  HISTORY_ID,
  LinkChevron,
  QUESTIONS_ID,
  REVIEWS_ID,
  scrollToPart,
  SECTION,
  SECTION_TITLE,
  SUMMARY_ID,
  ToPart,
} from "~/widgets/product-page/parts";
import { PriceHistory } from "~/widgets/product-page/price-history";
import { Questions } from "~/widgets/product-page/questions";
import { Reviews } from "~/widgets/product-page/reviews";
import { SectionTabs } from "~/widgets/product-page/section-tabs";
import { Sellers } from "~/widgets/product-page/sellers";
import { VariantPickers } from "~/widgets/product-page/variant-pickers";

const ONE_DECIMAL = { minimumFractionDigits: 1, maximumFractionDigits: 1 };
/** The grey badges of the brand and the category (PRD §12.4). */
const BADGE =
  "group/link bg-muted text-badge-text hover:bg-border focus-visible:ring-ring relative inline-flex h-[26px] min-w-0 items-center gap-0.5 rounded-full ps-2.5 pe-1.5 text-xs font-medium transition-colors duration-200 outline-none before:absolute before:inset-x-0 before:-inset-y-2 focus-visible:ring-2";
const PERCENT = { style: "percent" } as const;

/** `/p/[id]/[slug]` (PRD §12.4, boards `Product` and `MobileProduct`). The
 * chosen variant and seller are in the URL. */
export function ProductView({
  product: loaded,
  similar,
}: {
  product: ProductDetail;
  similar: ProductCardData[];
}) {
  const t = useT("product");
  const locale = useLocale() as Locale;
  const { data: product, refetch } = useProduct(loaded);
  useLiveDeals(product.nextSaleEnd, refetch);
  useRecordVisit(product.id);
  useCountView(product.id);
  const [params, setParams] = useQueryStates(choiceParsers);
  const { variant, offer } = choiceOf(product, params);
  const { title, titleEn, brand, categories, images } = product;
  // The first photo only: a changing option would restart Embla, which jumps.
  const [startIndex] = useState(variant.image ?? 0);
  // Slower than the house 20: a color pick can cross several photos at once.
  const slider = useSlider(images.length, { startIndex, duration: 35 });

  const pickVariant = (next: ProductVariant) => {
    void setParams({ variant: next.id, offer: null });
    if (next.image !== null) slider.go(next.image);
  };
  const pickOffer = (next: ProductOffer) => {
    void setParams({ variant: variant.id, offer: next.id });
    // On phones the price is in the bar, always in sight.
    scrollToPart(BUY_BOX_ID, "center");
  };

  const labels = product.axes.flatMap(({ key, options }) => {
    const option = options.find((o) => o.value === variant.attrs[key]);
    return option ? [localizeDigits(option.label, locale)] : [];
  });
  const name = labels.join(" · ");
  const fullName = [title, name].filter(Boolean).join(" · ");
  const hex =
    product.axes
      .find((axis) => axis.type === "color")
      ?.options.find((o) => o.value === variant.attrs.color)?.hex ?? null;
  const leaf = categories.at(-1);
  // What a review or a question would be about, as the page shows it now.
  const item = {
    title,
    image: images[variant.image ?? 0] ?? images[0]!,
    variantLabel: name,
  };
  const path = categories.map(({ slug, name }) => ({
    href: `/categories/${slug}`,
    name,
  }));
  const actions = (className?: string) => (
    <>
      <SaveButton
        productId={product.id}
        label={t("save", { title })}
        className={className}
      />
      <ShareButton
        name={title}
        label={t("share")}
        variant="icon"
        className={className}
      />
    </>
  );
  const compare = (className?: string) =>
    leaf && (
      <CompareButton
        item={{ id: product.id, title, image: images[0] ?? null }}
        category={leaf}
        className={className}
      />
    );
  return (
    <Frame
      back={leaf ? `/categories/${leaf.slug}` : "/products"}
      phoneCrumbs={
        <Breadcrumb parents={path.slice(-2, -1)} page={leaf?.name ?? title} />
      }
      crumbs={<Breadcrumb parents={path} page={title} />}
      gallery={
        <>
          <Gallery
            images={images}
            title={title}
            slider={slider}
            deal={offer?.flashDeal ?? false}
            rail={
              <>
                {actions()}
                <ToPart
                  part={HISTORY_ID}
                  aria-label={t("priceHistory")}
                  className={buttonVariants({ variant: "icon" })}
                >
                  <Ripple />
                  <Icon icon={ChartLineData02Icon} size={20} />
                </ToPart>
                {compare()}
              </>
            }
          />
          <div className="md:hidden">
            <Collapse show={offer?.flashDeal ?? false}>
              {offer?.flashDeal && <DealStrip offer={offer} />}
            </Collapse>
          </div>
        </>
      }
      heading={
        <>
          <div className="flex min-h-[26px] items-center gap-1.5">
            {brand && (
              <Link
                href={`/brands/${brand.slug}`}
                className={cn(BADGE, "shrink-0")}
              >
                {brand.name}
                <LinkChevron size={13} />
              </Link>
            )}
            {leaf && (
              <Link href={`/categories/${leaf.slug}`} className={BADGE}>
                <span className="truncate">{leaf.name}</span>
                <LinkChevron size={13} />
              </Link>
            )}
            <span className="ms-auto -me-2 flex md:hidden">
              {actions(NARROW)}
              {compare(NARROW)}
            </span>
          </div>
          <h1 className="text-[17px] leading-normal font-bold md:text-[30px] md:leading-[1.2] md:ltr:tracking-[-0.04em]">
            {title}
          </h1>
          {title !== titleEn && (
            <p
              lang="en"
              dir="ltr"
              className="text-muted-foreground text-[13px] md:text-sm rtl:text-end"
            >
              {titleEn}
            </p>
          )}
          <div className="pt-1 md:hidden">
            <Rating product={product} />
          </div>
        </>
      }
      details={
        <>
          <div className="max-md:hidden">
            <Rating product={product} />
          </div>
          <VariantPickers
            product={product}
            variant={variant}
            onPick={pickVariant}
          />
          <KeyFeatures groups={product.specGroups} />
        </>
      }
      pickers={product.axes.length > 0}
      box={<BuyBox offer={offer} offers={variant.offers} fullName={fullName} />}
      below={
        // One column on phones, where the specs come before the sellers.
        <div className="mx-auto flex w-full max-w-[1320px] flex-col md:px-6 md:pb-14">
          {offer && (
            <>
              <div className="border-muted order-1 border-t-8 md:hidden">
                <SellerRow offer={offer} offers={variant.offers} />
              </div>
              <Sellers
                variant={variant}
                name={name}
                chosen={offer}
                onPick={pickOffer}
              />
            </>
          )}
          <div className="max-md:contents md:order-4">
            <SectionTabs />
            <div
              className={cn(
                "max-md:contents md:grid md:items-start md:gap-10 md:pt-4",
                offer && "lg:grid-cols-[minmax(0,1fr)_296px]",
              )}
            >
              <div className="max-md:contents md:flex md:min-w-0 md:flex-col md:gap-6">
                <Description text={product.description} />
                <PriceHistory productId={product.id} variant={variant} />
                {product.specGroups.length > 0 && (
                  <Specifications groups={product.specGroups} />
                )}
                <Reviews product={product} item={item} />
                <Questions product={product} item={item} />
              </div>
              {offer && (
                <SummaryBox
                  offer={offer}
                  title={title}
                  image={images[variant.image ?? 0]}
                  name={name}
                  hex={hex}
                />
              )}
            </div>
          </div>
          {similar.length > 0 && (
            <section
              aria-labelledby="similar"
              className={cn(SECTION, "order-7 md:pt-10")}
            >
              <h2 id="similar" className={SECTION_TITLE}>
                {t("similar")}
              </h2>
              <ProductStrip products={similar} />
            </section>
          )}
        </div>
      }
      bar={<BuyBar offer={offer} fullName={fullName} />}
    />
  );
}

/** Where everything goes: one column on phones; on desktop the title over the
 * photos, the details and the buy box. */
function Frame({
  back,
  phoneCrumbs,
  crumbs,
  gallery,
  heading,
  details,
  pickers,
  box,
  below,
  bar,
}: {
  back: string;
  phoneCrumbs: ReactNode;
  crumbs: ReactNode;
  gallery: ReactNode;
  heading: ReactNode;
  details: ReactNode;
  /** Phones show only the pickers of the details. */
  pickers: boolean;
  box: ReactNode;
  below?: ReactNode;
  bar: ReactNode;
}) {
  return (
    <>
      <div className="bg-background border-border sticky top-0 z-30 border-b pt-[env(safe-area-inset-top)] md:hidden">
        <div className="flex h-13 items-center ps-1.5 pe-2">
          {/* Closes every product opened from here, back to the list. */}
          <BackButton
            href={back}
            close
            to={(path) => !path.startsWith("/p/")}
          />
          <span className="flex-1" />
          <PageActions />
        </div>
      </div>
      <div className="overflow-hidden px-4 pt-2 pb-1.5 whitespace-nowrap md:hidden">
        {phoneCrumbs}
      </div>
      <div className="mx-auto flex w-full max-w-[1320px] flex-col md:grid md:grid-cols-[minmax(0,300px)_minmax(0,1fr)] md:gap-x-8 md:gap-y-6 md:px-6 md:pt-5 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)_312px]">
        <div className="col-span-full max-md:hidden">{crumbs}</div>
        <div className="order-2 col-span-full flex flex-col gap-1.5 px-4 pt-3.5 pb-4 md:order-none md:-mt-2 md:p-0">
          {heading}
        </div>
        <div className="order-1 md:order-none md:row-span-2 lg:row-span-1">
          {gallery}
        </div>
        {pickers && <div className="bg-muted order-3 h-2 md:hidden" />}
        <div
          className={cn(
            "order-4 flex min-w-0 flex-col gap-3.5 p-4 md:order-none md:gap-[18px] md:p-0",
            !pickers && "max-md:hidden",
          )}
        >
          {details}
        </div>
        {box}
      </div>
      {below}
      {bar}
    </>
  );
}

/** The score, then links to the reviews and the questions, there even when
 * there are none (owner, 2026-12-20). */
function Rating({
  product: { rating, questionCount, reviewSummary },
}: {
  product: Pick<ProductDetail, "rating" | "questionCount" | "reviewSummary">;
}) {
  const t = useT("product");
  const locale = useLocale() as Locale;
  return (
    <div className="flex min-h-[26px] flex-wrap items-center gap-x-2 gap-y-2">
      <span className="flex items-center gap-[3px] text-[13px] leading-5">
        <Icon
          icon={StarIcon}
          size={13}
          className="text-star [&_path]:fill-current"
        />
        {rating.count === 0 ? (
          <span className="font-semibold">{t("new")}</span>
        ) : (
          <>
            <span aria-hidden className="font-price flex gap-[3px]">
              <strong className="font-bold">
                <AnimatedNumber value={rating.avg} options={ONE_DECIMAL} />
              </strong>
              <span className="text-faint">
                (<AnimatedNumber value={rating.count} />)
              </span>
            </span>
            <span className="sr-only">
              {t("rating", {
                rating: formatNumber(rating.avg, locale, ONE_DECIMAL),
                count: rating.count,
              })}
            </span>
          </>
        )}
      </span>
      {reviewSummary && (
        <ToPart
          part={SUMMARY_ID}
          className={cn(
            BADGE,
            "bg-ai-soft text-ai hover:bg-ai-soft-hover gap-1 ps-2 pe-2.5",
          )}
        >
          <Icon icon={AiMagicIcon} size={13} />
          {t("reviewSummary")}
        </ToPart>
      )}
      {(
        [
          [REVIEWS_ID, "reviewCount", rating.count],
          [QUESTIONS_ID, "questionCount", questionCount],
        ] as const
      ).map(([part, label, count]) => (
        <ToPart key={part} part={part} className={BADGE}>
          <span>
            {t.rich(label, {
              count,
              n: () => <AnimatedNumber value={count} />,
            })}
          </span>
          <LinkChevron size={13} />
        </ToPart>
      ))}
    </div>
  );
}

/** Phones: "Flash deal … 88% left · 04:12:37". */
function DealStrip({ offer }: { offer: ProductOffer }) {
  const t = useT("product");
  return (
    <div className="px-4 pt-3">
      <div className="bg-brand-soft text-link flex h-9 items-center justify-between rounded-lg px-3 text-[13px] font-semibold">
        <span>{t("flashDeal")}</span>
        <span>
          {t.rich("left", {
            n: () => (
              <AnimatedNumber
                value={(100 - offer.soldPct!) / 100}
                options={PERCENT}
              />
            ),
          })}
          {" · "}
          <DealTimer endsAt={offer.saleEndsAt!} />
        </span>
      </div>
    </div>
  );
}

/** The page while the server prepares it. */
export function ProductSkeleton() {
  const t = useT("product");
  const crumb = <Skeleton className="h-3.5 w-28" />;
  return (
    <>
      <p role="status" className="sr-only">
        {t("loading")}
      </p>
      <Frame
        back="/products"
        phoneCrumbs={<Breadcrumb page={crumb} />}
        crumbs={<Breadcrumb page={crumb} />}
        gallery={
          <div className="flex flex-col gap-3">
            <div className="grid aspect-4/3 place-items-center md:aspect-square">
              <Skeleton className="h-4/5 w-3/5 rounded-xl" />
            </div>
            <div className="flex gap-2 max-md:hidden">
              <Skeleton className="size-14 rounded-lg" />
              <Skeleton className="size-14 rounded-lg" />
            </div>
          </div>
        }
        heading={
          <>
            <Skeleton className="my-[3px] h-3.5 w-36 max-md:my-[15px]" />
            <Skeleton className="h-5 w-4/5 md:h-9 md:w-1/2" />
            <Skeleton className="mt-1 h-[26px] w-32 md:hidden" />
          </>
        }
        details={
          <>
            <Skeleton className="h-[26px] w-32 max-md:hidden" />
            <Skeleton className="h-4 w-32" />
            <div className="flex gap-2">
              {[1, 2, 3].map((n) => (
                <Skeleton key={n} className="size-7 rounded-full" />
              ))}
            </div>
            <Skeleton className="h-4 w-20" />
            <div className="flex gap-2">
              {[1, 2, 3].map((n) => (
                <Skeleton key={n} className="h-[30px] w-18 rounded-md" />
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2 max-md:hidden xl:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <Skeleton key={n} className="h-[57px] rounded-lg" />
              ))}
            </div>
          </>
        }
        pickers
        // The page's own space above the footer (`md:pb-14` under its parts).
        below={<div className="max-md:hidden md:h-14" />}
        box={<BuyBoxSkeleton />}
        bar={<BuyBarSkeleton />}
      />
    </>
  );
}
