"use client";

import { StarIcon } from "@hugeicons/core-free-icons";
import { AnimatePresence } from "motion/react";
import { useId } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { CountPill } from "~/components/filter-controls";
import { StatusBadge } from "~/components/status-badge";
import { MovingRow } from "~/components/moving";
import { useHydrated } from "~/hooks/use-hydrated";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { compact } from "~/lib/numbers";
import { cn } from "~/lib/utils";
import type { ProductOffer, ProductVariant } from "~/modules/products/types";
import { Icon } from "~/ui/icon";

import { LINK, LinkChevron, SECTION, SellerLogo, SELLERS_ID } from "./parts";

const ONE_DECIMAL = { minimumFractionDigits: 1, maximumFractionDigits: 1 };
const COLUMNS =
  "md:grid md:grid-cols-[minmax(0,1fr)_16%_14%_20%_14%] md:gap-4 md:px-4";

/** Everyone who sells the variant, the cheapest first (PRD §12.4): choosing
 * one puts it in the buy box. Rows on desktop, cards on phones. */
export function Sellers({
  variant,
  name,
  chosen,
  onPick,
}: {
  variant: ProductVariant;
  /** "Black · 256 GB"; empty for a product without variants. */
  name: string;
  chosen: ProductOffer;
  onPick: (offer: ProductOffer) => void;
}) {
  const t = useT("product");
  const group = useId();
  const { offers } = variant;
  return (
    <section
      id={SELLERS_ID}
      aria-labelledby={`${group}title`}
      className={cn(SECTION, "order-3 md:scroll-mt-4 md:gap-1.5 md:pt-8")}
    >
      <h2
        id={`${group}title`}
        className="flex items-center gap-1.5 text-base font-bold md:text-xl ltr:tracking-[-0.02em]"
      >
        <span className="md:hidden">{t("sellers")}</span>
        <span className="max-md:hidden">
          {name ? t("sellersFor", { variant: name }) : t("sellers")}
        </span>
        <span className="md:hidden">
          <CountPill count={offers.length} />
        </span>
      </h2>
      <p className="text-muted-foreground text-[13px] max-md:-mt-1 md:mb-2 md:text-sm">
        <span className="md:hidden">{t("sellersTextPhone")}</span>
        <span className="max-md:hidden">{t("sellersText")}</span>
      </p>
      <div
        aria-hidden
        className={cn(
          "border-border text-muted-foreground -mb-1.5 border-b py-3.5 text-xs font-semibold max-md:hidden",
          COLUMNS,
        )}
      >
        <span>{t("seller")}</span>
        <span>{t("warranty")}</span>
        <span>{t("shipsIn")}</span>
        <span>{t("note")}</span>
        <span className="text-end">{t("price")}</span>
      </div>
      {/* Rows by store: one that sells the next variant too stays still and
          only its numbers roll; the others come, go and move (owner,
          2026-12-27). Gaps are the rows' padding, so they close too. */}
      <div className="flex flex-col max-md:-mb-2">
        <AnimatePresence initial={false}>
          {offers.map((offer) => (
            <MovingRow
              key={offer.store.slug}
              className="border-border md:border-b md:last:border-b-0"
            >
              {/* Padding inside: a closing row's height reaches 0. */}
              <div className="max-md:pb-2">
                <SellerOption
                  offer={offer}
                  group={group}
                  on={offer === chosen}
                  onPick={() => onPick(offer)}
                />
              </div>
            </MovingRow>
          ))}
        </AnimatePresence>
      </div>
    </section>
  );
}

function SellerOption({
  offer,
  group,
  on,
  onPick,
}: {
  offer: ProductOffer;
  group: string;
  on: boolean;
  onPick: () => void;
}) {
  const t = useT();
  const hydrated = useHydrated();
  const { store, warrantyMonths, shipsInDays, note } = offer;
  const { rating, salesCount } = store;
  const warranty =
    warrantyMonths > 0
      ? t("product.months", { count: warrantyMonths })
      : t("product.noWarranty");
  return (
    <label
      className={cn(
        "has-focus-visible:ring-ring relative flex cursor-pointer items-center gap-2.5 transition-[background-color,border-color] duration-200 outline-none has-focus-visible:ring-2 max-md:rounded-xl max-md:border max-md:p-3 md:py-3.5 md:has-focus-visible:ring-inset",
        COLUMNS,
        on
          ? "max-md:border-brand md:bg-muted/50"
          : "max-md:border-border hover:bg-muted/50",
      )}
    >
      <span className="flex min-w-0 flex-1 items-center gap-2.5 md:gap-3">
        <input
          type="radio"
          name={group}
          checked={on}
          disabled={!hydrated}
          onChange={onPick}
          className="peer absolute size-px opacity-0"
        />
        <span
          aria-hidden
          className="border-faint/50 bg-background peer-checked:border-brand peer-checked:bg-brand grid size-5 shrink-0 place-items-center rounded-full border-[1.5px] transition-[background-color,border-color,box-shadow] duration-200 peer-checked:shadow-[0_3px_8px_-2px_rgb(214_31_58/0.45)] motion-reduce:transition-none"
        >
          <span
            className={cn(
              "bg-background size-2 rounded-full transition-[scale] duration-350 ease-[cubic-bezier(.34,1.56,.64,1)] motion-reduce:transition-none",
              !on && "scale-0",
            )}
          />
        </span>
        <SellerLogo store={store} size={36} />
        <span className="text-muted-foreground flex min-w-0 flex-1 flex-col gap-0.5 text-xs">
          <span className="text-foreground flex items-center gap-1.5 text-sm">
            <strong className="truncate font-semibold">{store.name}</strong>
            {store.isPlatform && (
              <StatusBadge tone="ok" size="sm">
                {t("store.official")}
              </StatusBadge>
            )}
          </span>
          <span className="flex flex-wrap items-center gap-x-2">
            <span className="flex items-center gap-1">
              {rating.count > 0 ? (
                <>
                  <Icon
                    icon={StarIcon}
                    size={12}
                    className="text-star [&_path]:fill-current"
                  />
                  <AnimatedNumber value={rating.avg} options={ONE_DECIMAL} />
                </>
              ) : (
                t("store.noRatings")
              )}
              {" · "}
              <span>
                {t.rich("product.salesCount", {
                  n: () => (
                    <AnimatedNumber
                      value={salesCount}
                      options={compact(salesCount, 1000)}
                    />
                  ),
                })}
              </span>
            </span>
            <ViewStore store={store} className="max-md:hidden" />
          </span>
          <span className="md:hidden">
            {warrantyMonths > 0
              ? t("product.warrantyFor", { count: warrantyMonths })
              : warranty}
            {" · "}
            {t("product.ships", { count: shipsInDays })}
          </span>
          {note && <span className="md:hidden">{note}</span>}
          <ViewStore store={store} className="min-h-6 self-start md:hidden" />
        </span>
      </span>
      <span className="text-sm max-md:hidden">{warranty}</span>
      <span className="text-sm max-md:hidden">
        {t("product.days", { count: shipsInDays })}
      </span>
      <span className="text-muted-foreground text-sm max-md:hidden">
        {note ?? "—"}
      </span>
      <strong className="font-price shrink-0 text-[15px] font-extrabold md:text-end">
        <AnimatedNumber value={offer.price} money />
      </strong>
    </label>
  );
}

const ViewStore = ({
  store,
  className,
}: {
  store: ProductOffer["store"];
  className: string;
}) => {
  const t = useT("product");
  return (
    <Link
      href={`/stores/${store.slug}`}
      aria-label={t("viewStoreOf", { name: store.name })}
      className={cn(LINK, "text-xs", className)}
    >
      {t("viewStore")}
      <LinkChevron size={13} />
    </Link>
  );
};
