"use client";

import { DeliveryTruck01Icon } from "@hugeicons/core-free-icons";
import { AnimatePresence } from "motion/react";
import { useLocale } from "next-intl";
import { useId } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { StatusBadge } from "~/components/status-badge";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatDayMonth } from "~/lib/dates";
import { cn } from "~/lib/utils";
import type { CartShipment } from "~/modules/cart/types";
import { Icon } from "~/ui/icon";
import { SellerLogo } from "~/widgets/product-page/parts";

import { Line } from "./cart-line";
import { Folding } from "./folding";

export function arrivalOf(shipsInDays: number, locale: Locale) {
  const day = new Date();
  day.setDate(day.getDate() + shipsInDays);
  return formatDayMonth(day.toISOString(), locale);
}

/** The lines of one store, which travel together (PRD §12.5). */
export function Shipment({
  shipment,
  number,
  first,
}: {
  shipment: CartShipment;
  first: boolean;
  /** None when nothing in it can be sent. */
  number: number | undefined;
}) {
  const t = useT();
  const locale = useLocale() as Locale;
  const id = useId();
  const { store, lines, shippingFee, shipsInDays } = shipment;
  return (
    <section
      aria-labelledby={id}
      className={cn(
        "md:border-border md:rounded-2xl md:border",
        !first && "max-md:border-muted max-md:border-t-8",
      )}
    >
      <div className="md:border-border grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-0.5 px-4 pt-3.5 pb-2.5 md:grid-cols-[auto_minmax(0,1fr)_auto] md:border-b md:px-5 md:pb-3.5">
        <span className="row-span-2">
          <SellerLogo store={store} size={32} />
        </span>
        <div
          className={cn(
            "flex min-w-0 items-center gap-2",
            !number && "row-span-2",
          )}
        >
          <h2
            id={id}
            className="truncate font-sans text-sm font-semibold tracking-normal"
          >
            {t("cart.soldBy", { name: store.name })}
          </h2>
          {store.isPlatform && (
            <StatusBadge tone="ok" size="sm" className="max-md:hidden">
              {t("store.official")}
            </StatusBadge>
          )}
          {number && <Fee fee={shippingFee} className="md:hidden" />}
        </div>
        {number && (
          <>
            <Fee
              fee={shippingFee}
              className="col-start-3 row-span-2 row-start-1 max-md:hidden"
            />
            <p className="text-muted-foreground col-start-2 flex min-w-0 items-center gap-1.5 text-[13px]">
              <Icon
                icon={DeliveryTruck01Icon}
                size={14}
                className="text-faint"
              />
              <span className="truncate">
                {t("cart.shipment", {
                  n: number,
                  date: arrivalOf(shipsInDays, locale),
                })}
              </span>
            </p>
          </>
        )}
      </div>
      <ul>
        <AnimatePresence initial={false}>
          {lines.map((line, i) => (
            <Folding key={line.offerId} as="li">
              <div className={i > 0 ? "border-border border-t" : undefined}>
                <Line line={line} />
              </div>
            </Folding>
          ))}
        </AnimatePresence>
      </ul>
    </section>
  );
}

export function Fee({ fee, className }: { fee: number; className?: string }) {
  const t = useT("cart");
  return (
    <StatusBadge tone={fee === 0 ? "ok" : "off"} className={className}>
      {fee === 0 ? (
        t("free")
      ) : (
        <span>
          {t.rich("fee", { n: () => <AnimatedNumber value={fee} money /> })}
        </span>
      )}
    </StatusBadge>
  );
}
