"use client";

import {
  DeliveryReturn01Icon,
  DeliveryTruck01Icon,
  SecurityCheckIcon,
} from "@hugeicons/core-free-icons";
import Image from "next/image";
import type { ReactNode } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { Collapse } from "~/components/collapse";
import { StatusBadge } from "~/components/status-badge";
import { Slide } from "~/components/slide";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { AddToCart } from "~/modules/cart/components/add-to-cart";
import type { ProductOffer } from "~/modules/products/types";
import { Icon, type IconSvgElement } from "~/ui/icon";
import { Skeleton } from "~/ui/skeleton";

import {
  BUY_BOX_ID,
  DealTimer,
  LINK,
  LinkChevron,
  OldPrice,
  Performance,
  SellerLogo,
  SELLERS_ID,
  ToPart,
} from "./parts";

const LOW_STOCK = 3;
const BOX =
  "border-border flex flex-col gap-4 rounded-2xl border p-5 max-md:hidden";

type Props = {
  /** The chosen one; none when the variant is sold out. */
  offer: ProductOffer | undefined;
  /** All the sellers of the variant. */
  offers: ProductOffer[];
  /** "iPhone 17 · Black · 256 GB", for the cart's toast. */
  fullName: string;
};

/** Who sells it, on what terms and for how much (PRD §12.4, board `Product`).
 * Phones have `SellerRow` and `BuyBar` instead. */
export function BuyBox({ offer, offers, fullName }: Props) {
  const t = useT("product");
  const others = offers.filter((o) => o !== offer);
  return (
    <aside
      id={BUY_BOX_ID}
      aria-label={t("seller")}
      className={cn(BOX, "below-header-4 sticky self-start")}
    >
      {offer ? (
        <>
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-sans text-[15px] font-semibold">
              {t("seller")}
            </h2>
            {others.length > 0 && (
              <ToPart part={SELLERS_ID} className={LINK}>
                {t("otherSellers", { count: others.length })}
                <LinkChevron />
              </ToPart>
            )}
          </div>
          {/* By store: another variant from the same seller stays still. */}
          <Slide id={offer.store.slug} className="flex flex-col gap-4">
            <Seller offer={offer} />
          </Slide>
          <div className="flex flex-col gap-1">
            <Collapse show={offer.oldPrice !== null}>
              <OldPrice
                offer={offer}
                className="gap-2 text-sm"
                pillClassName="h-[22px] px-[9px] text-xs"
              />
            </Collapse>
            <strong className="font-price text-[32px] leading-[1.25] font-extrabold tracking-[-0.04em]">
              {offer.oldPrice !== null && (
                <span className="sr-only">{t("now")}</span>
              )}
              <AnimatedNumber value={offer.price} money />
            </strong>
            <Stock offer={offer} />
          </div>
          <AddToCart offer={offer} name={fullName} />
          {others.length > 0 && (
            <ToPart
              part={SELLERS_ID}
              className="group/link bg-muted hover:bg-border focus-visible:ring-ring flex items-center justify-between gap-2 rounded-lg px-3.5 py-3 text-[13px] transition-colors duration-200 outline-none focus-visible:ring-2"
            >
              <span>
                {t.rich("otherFrom", {
                  n: () => (
                    <strong className="font-price font-bold">
                      <AnimatedNumber
                        value={Math.min(...others.map((o) => o.price))}
                        money
                      />
                    </strong>
                  ),
                })}
              </span>
              <LinkChevron />
            </ToPart>
          )}
        </>
      ) : (
        <>
          <div className="flex flex-col gap-1">
            <h2 className="font-sans text-lg font-semibold">
              {t("outOfStock")}
            </h2>
            <p className="text-muted-foreground text-[13px]">
              {t("unavailable")}
            </p>
          </div>
          <AddToCart offer={offer} name={fullName} />
        </>
      )}
    </aside>
  );
}

function Seller({ offer }: { offer: ProductOffer }) {
  const t = useT();
  const { store, warrantyMonths, shipsInDays } = offer;
  return (
    <>
      <div className="flex items-center gap-3">
        <SellerLogo store={store} size={40} />
        <div className="flex min-w-0 flex-col gap-[3px]">
          <span className="flex items-center gap-1.5">
            <strong className="truncate text-[15px] font-semibold">
              {store.name}
            </strong>
            {store.isPlatform && (
              <StatusBadge tone="ok" size="sm">
                {t("store.official")}
              </StatusBadge>
            )}
          </span>
          <span className="text-muted-foreground text-[13px]">
            <Performance store={store} />
          </span>
        </div>
      </div>
      <ul className="border-border flex flex-col gap-[11px] border-y py-3.5 text-[13px]">
        <Term
          icon={SecurityCheckIcon}
          className={warrantyMonths > 0 ? "text-like" : "text-faint"}
        >
          {warrantyMonths > 0
            ? t("product.warrantyFor", { count: warrantyMonths })
            : t("product.noWarranty")}
        </Term>
        <Term icon={DeliveryTruck01Icon}>
          {t("product.ships", { count: shipsInDays })}
        </Term>
        <Term icon={DeliveryReturn01Icon}>
          {store.returnDays > 0
            ? t("product.returns", { count: store.returnDays })
            : t("product.noReturns")}
        </Term>
      </ul>
    </>
  );
}

const Term = ({
  icon,
  className,
  children,
}: {
  icon: IconSvgElement;
  className?: string;
  children: ReactNode;
}) => (
  <li className="flex items-center gap-2.5">
    <Icon icon={icon} size={18} className={className} />
    {children}
  </li>
);

/** "Only 2 left · deal ends in 04:12:37". */
function Stock({ offer }: { offer: ProductOffer }) {
  const t = useT("product");
  const low = offer.stock <= LOW_STOCK;
  return (
    <span
      className={cn(
        "text-[13px] font-medium transition-colors duration-200",
        low ? "text-link" : "text-like",
      )}
    >
      {low
        ? t.rich("onlyLeft", {
            n: () => <AnimatedNumber value={offer.stock} />,
          })
        : t("available")}
      {offer.flashDeal && (
        <span className="text-link">
          {" · "}
          {t.rich("endsIn", {
            n: () => <DealTimer endsAt={offer.saleEndsAt!} />,
          })}
        </span>
      )}
    </span>
  );
}

/** The chosen offer again, beside the long lower page on desktop. */
export function SummaryBox({
  offer,
  title,
  image,
  name,
  hex,
}: {
  offer: ProductOffer;
  title: string;
  image: string | undefined;
  /** "Black · 256 GB"; empty for a product without variants. */
  name: string;
  /** Its color, when it has one. */
  hex: string | null;
}) {
  const t = useT("product");
  const { store, warrantyMonths, shipsInDays } = offer;
  return (
    <aside
      aria-label={t("summary")}
      className="border-border bg-background below-header-16 sticky flex flex-col gap-3.5 rounded-2xl border p-4 max-lg:hidden"
    >
      <Collapse show={offer.flashDeal}>
        {offer.flashDeal && (
          <span className="text-link text-[13px] font-semibold">
            {t("flashDeal")}
            {" · "}
            <DealTimer endsAt={offer.saleEndsAt!} />
          </span>
        )}
      </Collapse>
      <div className="flex items-center gap-3">
        <span className="bg-muted relative size-14 shrink-0 overflow-hidden rounded-lg">
          {image && (
            <Image
              src={image}
              alt=""
              fill
              sizes="56px"
              draggable={false}
              className="object-contain p-1.5"
            />
          )}
        </span>
        <span className="flex min-w-0 flex-col gap-1">
          <strong className="line-clamp-2 text-[13px] leading-[1.4] font-semibold">
            {title}
          </strong>
          {name && (
            <span className="text-muted-foreground flex items-center gap-1.5 text-xs">
              {hex && (
                <span
                  aria-hidden
                  style={{ backgroundColor: hex }}
                  className="ring-foreground/18 size-2.5 shrink-0 rounded-full ring-1 transition-colors duration-200"
                />
              )}
              <span className="truncate">{name}</span>
            </span>
          )}
        </span>
      </div>
      <ul className="border-border flex flex-col gap-[9px] border-y py-3 text-[13px]">
        <li className="flex items-center gap-2.5">
          <SellerLogo store={store} size={18} />
          <span className="truncate">{store.name}</span>
        </li>
        <Term
          icon={SecurityCheckIcon}
          className={warrantyMonths > 0 ? "text-like" : "text-faint"}
        >
          {warrantyMonths > 0
            ? t("warrantyFor", { count: warrantyMonths })
            : t("noWarranty")}
        </Term>
        <Term icon={DeliveryTruck01Icon}>
          {t("ships", { count: shipsInDays })}
        </Term>
      </ul>
      <div className="flex flex-col">
        <Collapse show={offer.oldPrice !== null}>
          <OldPrice
            offer={offer}
            className="gap-2 pb-1 text-[13px]"
            pillClassName="h-5 px-2 text-[11px]"
          />
        </Collapse>
        <strong className="font-price text-2xl leading-[1.1] font-extrabold tracking-[-0.03em]">
          {offer.oldPrice !== null && (
            <span className="sr-only">{t("now")}</span>
          )}
          <AnimatedNumber value={offer.price} money />
        </strong>
      </div>
      <AddToCart
        offer={offer}
        name={[title, name].filter(Boolean).join(" · ")}
        className="h-10"
        stepperClassName="w-[100px]"
      />
    </aside>
  );
}

/** Phones: the price and the button, always at hand at the bottom. */
export function BuyBar({ offer, fullName }: Omit<Props, "offers">) {
  const t = useT("product");
  return (
    <Bar>
      <div className="flex min-w-24 shrink-0 flex-col justify-center">
        {offer ? (
          <>
            <Collapse show={offer.oldPrice !== null}>
              <OldPrice
                offer={offer}
                className="h-[22px] gap-1.5 pb-1 text-xs"
                pillClassName="h-[18px] px-1.5 text-[11px]"
              />
            </Collapse>
            <strong className="font-price text-xl leading-none font-extrabold tracking-[-0.02em]">
              {offer.oldPrice !== null && (
                <span className="sr-only">{t("now")}</span>
              )}
              <AnimatedNumber value={offer.price} money />
            </strong>
          </>
        ) : (
          <strong className="text-sm font-semibold">{t("outOfStock")}</strong>
        )}
      </div>
      <AddToCart
        offer={offer}
        name={fullName}
        compact
        className="ms-auto max-w-[200px] min-w-0 flex-1"
      />
    </Bar>
  );
}

const Bar = ({ children }: { children: ReactNode }) => (
  <div
    data-action-bar
    className="bg-background border-border fixed inset-x-0 bottom-0 z-40 flex items-center gap-4 border-t px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] shadow-[0_-6px_20px_rgb(0_0_0/0.06)] md:hidden"
  >
    {children}
  </div>
);

export const BuyBarSkeleton = () => (
  <Bar>
    <Skeleton className="h-5 w-24" />
    <Skeleton className="ms-auto h-11 max-w-[200px] flex-1 rounded-lg" />
  </Bar>
);

export const BuyBoxSkeleton = () => (
  <div className={BOX}>
    <Skeleton className="my-1 h-4 w-20" />
    <div className="flex items-center gap-3">
      <Skeleton className="size-10 rounded-xl" />
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-3 w-36" />
      </div>
    </div>
    <div className="border-border flex flex-col gap-[11px] border-y py-3.5">
      {["w-36", "w-28", "w-40"].map((width) => (
        <div key={width} className="flex h-5 items-center gap-2.5">
          <Skeleton className="size-[18px]" />
          <Skeleton className={`h-3 ${width}`} />
        </div>
      ))}
    </div>
    <Skeleton className="h-9 w-40" />
    <Skeleton className="h-3 w-24" />
    <Skeleton className="h-11 w-full rounded-lg" />
  </div>
);

/** Phones: who sells the chosen offer, and the way to the others. */
export function SellerRow({ offer, offers }: Omit<Props, "fullName">) {
  const t = useT("product");
  if (!offer) return null;
  return (
    <ToPart
      part={SELLERS_ID}
      className="focus-visible:ring-ring relative flex items-center gap-3 px-4 py-3.5 outline-none focus-visible:ring-2 focus-visible:ring-inset"
    >
      <Slide
        id={offer.store.slug}
        frameClassName="min-w-0 flex-1"
        className="flex items-center gap-3"
      >
        <SellerLogo store={offer.store} size={36} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <strong className="truncate text-sm font-semibold">
            {offer.store.name}
          </strong>
          <span className="text-muted-foreground truncate text-[13px]">
            <Performance store={offer.store} />
            {" · "}
            {offer.warrantyMonths > 0
              ? t("warrantyFor", { count: offer.warrantyMonths })
              : t("noWarranty")}
          </span>
        </span>
      </Slide>
      <span className={LINK}>
        {offers.length > 1
          ? t("moreSellers", { count: offers.length - 1 })
          : t("seller")}
        <LinkChevron />
      </span>
    </ToPart>
  );
}
