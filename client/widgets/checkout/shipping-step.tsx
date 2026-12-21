import {
  Calendar03Icon,
  InformationCircleIcon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import Image from "next/image";
import { useId } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { Swap } from "~/components/swap";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatNumber } from "~/lib/numbers";
import type { Address } from "~/modules/addresses/types";
import { linesOf, nameOf } from "~/modules/cart/queries";
import type { Cart, CartLine, CartShipment } from "~/modules/cart/types";
import { Icon } from "~/ui/icon";
import { Skeleton } from "~/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "~/ui/tooltip";
import { arrivalOf, Fee } from "~/widgets/cart/shipment";
import { SellerLogo } from "~/widgets/product-page/parts";

import { DeliverCard } from "./deliver-card";

const CARD =
  "max-md:border-muted md:border-border max-md:border-t-8 md:rounded-2xl md:border";

/** Where it goes, and what each store sends (PRD §12.5, boards
 * `CheckoutShipping`, `MobileCheckoutShipping`). */
export function ShippingStep({
  address,
  cart,
}: {
  address: Address;
  cart: Cart | undefined;
}) {
  const shipments = (cart?.shipments ?? [])
    .map((s) => ({ ...s, lines: s.lines.filter((l) => l.stock > 0) }))
    .filter((s) => s.lines.length > 0);
  return (
    <div className="flex flex-col md:gap-4">
      <DeliverCard address={address} />
      <Swap id={cart ? "ready" : "loading"} className="flex flex-col md:gap-4">
        {cart ? (
          <>
            {shipments.map((shipment, i) => (
              <ShipmentCard
                key={shipment.store.slug}
                shipment={shipment}
                number={i + 1}
                total={shipments.length}
              />
            ))}
            <Unavailable lines={linesOf(cart).filter((l) => l.stock === 0)} />
          </>
        ) : (
          <Loading />
        )}
      </Swap>
    </div>
  );
}

/** Its lines are those that can be sent. */
function ShipmentCard({
  shipment: { store, lines, shippingFee, shipsInDays },
  number,
  total,
}: {
  shipment: CartShipment;
  number: number;
  total: number;
}) {
  const t = useT();
  const locale = useLocale() as Locale;
  const id = useId();
  const count = lines.reduce((n, l) => n + l.qty, 0);
  return (
    <section aria-labelledby={id} className={CARD}>
      <div className="md:border-border flex items-center gap-3 px-4 pt-3.5 pb-2.5 md:border-b md:px-5 md:pb-3.5">
        <SellerLogo store={store} size={32} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2
            id={id}
            className="font-sans text-sm font-semibold tracking-normal"
          >
            {t("checkout.shipmentOf", { n: number, total })}
          </h2>
          <p className="text-muted-foreground flex min-w-0 text-[13px]">
            <span className="truncate">
              {t("cart.soldBy", { name: store.name })}
            </span>
            <span className="shrink-0 whitespace-pre">
              {" · "}
              {t.rich("cart.items", {
                count,
                n: () => <AnimatedNumber value={count} />,
              })}
            </span>
          </p>
        </div>
        <Fee fee={shippingFee} />
      </div>
      <div className="flex flex-col gap-4 px-4 pt-1 pb-5 md:px-5 md:pt-4">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <Icon icon={Calendar03Icon} size={18} className="text-ok" />
          {t("checkout.arrives", { date: arrivalOf(shipsInDays, locale) })}
        </p>
        <ul className="flex flex-wrap gap-3">
          {lines.map((line) => (
            <li key={line.offerId}>
              <Thumb line={line} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Thumb({ line }: { line: CartLine }) {
  const t = useT("checkout");
  const locale = useLocale() as Locale;
  const name = nameOf(line);
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            role="img"
            tabIndex={0}
            aria-label={t("thumb", { name, count: line.qty })}
          />
        }
        className="border-border focus-visible:ring-ring relative block size-17 rounded-xl border outline-none focus-visible:ring-2 md:size-19"
      >
        {line.product.image && (
          <Image
            src={line.product.image}
            alt=""
            fill
            sizes="76px"
            draggable={false}
            className="object-contain p-1.5"
          />
        )}
        {line.qty > 1 && (
          <span
            aria-hidden
            className="bg-primary text-primary-foreground ring-background pill-center absolute -end-1.5 -bottom-1.5 h-[22px] min-w-[22px] rounded-full px-1.5 text-xs font-bold ring-2"
          >
            <span dir="ltr">×{formatNumber(line.qty, locale)}</span>
          </span>
        )}
      </TooltipTrigger>
      <TooltipContent>{name}</TooltipContent>
    </Tooltip>
  );
}

function Unavailable({ lines }: { lines: CartLine[] }) {
  const t = useT("checkout");
  if (lines.length === 0) return null;
  return (
    <p
      role="note"
      className="bg-muted text-ink-hover flex items-start gap-2.5 rounded-xl px-3.5 py-3 text-[13px] leading-[1.45] max-md:mx-4 max-md:mt-3 max-md:mb-1 md:text-sm"
    >
      <Icon
        icon={InformationCircleIcon}
        size={18}
        className="text-muted-foreground mt-px"
      />
      <span>
        {t.rich("unavailable", {
          count: lines.length,
          name: lines[0]!.product.title,
          n: () => <AnimatedNumber value={lines.length} />,
        })}
      </span>
    </p>
  );
}

const Loading = () => (
  <div className={CARD}>
    <div className="md:border-border flex items-center gap-3 px-4 pt-3.5 pb-2.5 md:border-b md:px-5 md:pb-3.5">
      <Skeleton className="size-8 rounded-[10px]" />
      <div className="flex h-10 flex-1 flex-col justify-center gap-2">
        <Skeleton className="h-3.5 w-28" />
        <Skeleton className="h-3 w-40" />
      </div>
      <Skeleton className="h-6 w-24 rounded-full" />
    </div>
    <div className="flex flex-col gap-4 px-4 pt-1 pb-5 md:px-5 md:pt-4">
      <Skeleton className="h-5 w-32" />
      <div className="flex gap-3">
        <Skeleton className="size-17 rounded-xl md:size-19" />
        <Skeleton className="size-17 rounded-xl md:size-19" />
      </div>
    </div>
  </div>
);
