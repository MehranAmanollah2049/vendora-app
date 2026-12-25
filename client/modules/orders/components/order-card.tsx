"use client";

import {
  CancelCircleIcon,
  CreditCardIcon,
  DeliveryTruck01Icon,
  HourglassIcon,
  MoneyReceive01Icon,
  PackageDeliveredIcon,
  PackageProcessIcon,
  StarIcon,
  Wallet01Icon,
} from "@hugeicons/core-free-icons";
import { useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import Image from "next/image";
import { memo, useEffect, type ReactNode } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { MoreLink } from "~/components/more-link";
import { RollingText } from "~/components/rolling-text";
import { StatusBadge, type StatusTone } from "~/components/status-badge";
import { useNow } from "~/hooks/use-now";
import { Link } from "~/i18n/navigation";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatDate, formatDayMonth } from "~/lib/dates";
import { formatNumber, localizeDigits } from "~/lib/numbers";
import { cn } from "~/lib/utils";
import { buttonVariants } from "~/ui/button";
import { Icon, type IconSvgElement } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";

import { orderKeys } from "../keys";
import type { OrderCard as Card, OrderTab, ShipmentStatus } from "../types";

/** The tab an order is listed under, as `GET /me/orders` sorts them. */
export const tabOf = ({ status }: Pick<Card, "status">): OrderTab =>
  status === "pending_payment"
    ? "unpaid"
    : status === "paid"
      ? "active"
      : status === "completed"
        ? "delivered"
        : "cancelled";

/** A shipment's status pill (PRD §14.6), for buyers and sellers alike. */
export const SHIP_TONE: Record<
  ShipmentStatus | "awaiting_payment",
  StatusTone
> = {
  awaiting_payment: "wait",
  paid: "progress",
  checking: "progress",
  sending: "progress",
  delivered: "ok",
  cancelled: "off",
};

export const ORDER_TONE: Record<OrderTab, StatusTone> = {
  active: "progress",
  unpaid: "wait",
  delivered: "ok",
  cancelled: "off",
};

function Line({
  icon,
  tone,
  children,
}: {
  icon: IconSvgElement;
  tone?: "red" | "green";
  children: ReactNode;
}) {
  return (
    <li
      className={cn(
        "flex items-center gap-2",
        tone === "red" && "text-brand font-semibold",
        tone === "green" && "text-like font-medium",
      )}
    >
      <Icon icon={icon} size={18} className={tone ? undefined : "text-faint"} />
      <span className="min-w-0">{children}</span>
    </li>
  );
}

/** The time left to pay, "12:04" in the page's digits (a blank one until
 * the clock is known). Orders are asked again once it is up, as the expiry
 * event can be late or missed. */
export function useHoldTime(expiresAt: string): string {
  const locale = useLocale() as Locale;
  const client = useQueryClient();
  const now = useNow();
  const end = Math.floor(Date.parse(expiresAt) / 1000);
  const left = Math.max(0, end - (now ?? end));
  const over = now !== null && left === 0;
  useEffect(() => {
    if (over) void client.invalidateQueries({ queryKey: orderKeys.all });
  }, [over, client]);
  if (now === null) return "\u2007:\u2007\u2007";
  return localizeDigits(
    `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`,
    locale,
  );
}

/** "Pay within 12:04 to keep these items". */
function HoldLine({ expiresAt }: { expiresAt: string }) {
  const t = useT("account.orders");
  const time = useHoldTime(expiresAt);
  return (
    <Line icon={HourglassIcon} tone="red">
      <span role="timer">
        {t.rich("payWithin", {
          b: () => (
            <b className="tabular-nums" dir="ltr">
              <RollingText text={time} />
            </b>
          ),
        })}
      </span>
    </Line>
  );
}

/**
 * One order on the Orders page (PRD §12.6, boards `AccountOrders` and
 * `MobileAccountOrders`): status, number, date, total and Details; a line per
 * shipment (or the hold, delivery or refund) and the payment line; the first
 * items; Pay / Cancel order while unpaid, Write a review once delivered.
 * Phones: status and Details, then number and total, then the date; each
 * order is its own section under an 8px grey band (owner, 2026-12-22).
 */
export const OrderCard = memo(function OrderCard({
  order,
  actions,
}: {
  order: Card;
  /** Pay and Cancel for an unpaid one. */
  actions?: ReactNode;
}) {
  const t = useT("account.orders");
  const td = useT("account.dashboard");
  const locale = useLocale() as Locale;
  const tab = tabOf(order);
  const delivered = order.shipments
    .filter((s) => s.status === "delivered")
    .map((s) => s.since)
    .sort()
    .at(-1);
  const review = order.items[0]?.product;

  return (
    <article
      aria-label={td("order", { number: order.number })}
      className="bg-background max-md:border-muted md:border-border max-md:border-t-8 md:rounded-2xl md:border"
    >
      <div className="md:border-border grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-1.5 px-4 pt-3.5 pb-2.5 md:flex md:flex-wrap md:gap-3 md:border-b md:px-5 md:py-4">
        <StatusBadge
          tone={ORDER_TONE[tab]}
          live={tab === "active"}
          className="justify-self-start"
        >
          {t(`status.${tab}`)}
        </StatusBadge>
        <span className="col-start-2 row-start-1 justify-self-end md:order-last">
          <MoreLink href={`/account/orders/${order.id}`}>
            {td("details")}
          </MoreLink>
        </span>
        <b className="mt-1 truncate text-[15px] font-bold md:mt-0">
          {td("order", { number: order.number })}
        </b>
        <AnimatedNumber
          value={order.total}
          money
          className="font-price mt-1 text-base font-extrabold md:order-4 md:ms-auto md:mt-0 md:text-[17px]"
        />
        <small className="text-muted-foreground col-span-2 text-xs md:order-3 md:text-[13px]">
          {formatDate(order.createdAt, locale)}
        </small>
      </div>

      <div className="flex flex-col gap-3 px-4 pb-3.5 md:flex-row md:items-center md:gap-4 md:px-5 md:py-4">
        <ul className="text-badge-text flex min-w-0 flex-1 flex-col gap-1.5 text-[13px] md:text-sm">
          {tab === "active" &&
            order.shipments.map((s, i) => (
              <Line
                key={s.id}
                icon={
                  s.status === "sending"
                    ? DeliveryTruck01Icon
                    : PackageProcessIcon
                }
              >
                {t("line", {
                  n: formatNumber(i + 1, locale),
                  store: s.store.name,
                  status: t(`states.${s.status}`),
                })}
              </Line>
            ))}
          {tab === "unpaid" && <HoldLine expiresAt={order.expiresAt} />}
          {tab === "delivered" && delivered && (
            <Line icon={PackageDeliveredIcon} tone="green">
              {t("deliveredOn", { date: formatDayMonth(delivered, locale) })}
            </Line>
          )}
          {tab === "cancelled" && (
            // shortcut: no amount, as `GET /me/orders` doesn't send it; add `refunded` there if buyers ask
            <Line icon={order.paidAt ? MoneyReceive01Icon : CancelCircleIcon}>
              {t(order.paidAt ? "refunded" : "cancelledUnpaid")}
            </Line>
          )}
          <Line
            icon={
              order.paymentMethod === "wallet" ? Wallet01Icon : CreditCardIcon
            }
          >
            {order.shipments.length > 1
              ? t("shipments", {
                  count: order.shipments.length,
                  method: t(
                    order.paymentMethod === "wallet" ? "wallet" : "card",
                  ),
                })
              : t(order.paymentMethod === "wallet" ? "wallet" : "card")}
          </Line>
        </ul>
        <ul aria-label={t("items")} className="flex shrink-0 gap-2">
          {order.items.map((item, i) => (
            <li
              key={i}
              title={item.title}
              className="border-border relative size-14 shrink-0 rounded-xl border md:size-16"
            >
              <Image
                src={item.image}
                alt={item.title}
                fill
                sizes="64px"
                draggable={false}
                className="rounded-xl object-contain p-1.5"
              />
              {item.qty > 1 && (
                <span className="pill-center bg-primary text-primary-foreground ring-background font-price absolute -end-1.5 -bottom-1.5 h-5 min-w-5 rounded-full px-[5px] text-[11px] font-bold ring-2">
                  ×{formatNumber(item.qty, locale)}
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>

      {tab === "unpaid" && actions}
      {tab === "delivered" && review && (
        <div className="flex flex-wrap gap-2.5 px-4 pb-4 md:px-5">
          <Link
            href={`/p/${review.id}/${review.slug}#reviews`}
            className={buttonVariants({
              variant: "secondary",
              className: "max-md:h-11 max-md:flex-1",
            })}
          >
            <Ripple />
            <Icon icon={StarIcon} size={18} />
            {t("review")}
          </Link>
        </div>
      )}
    </article>
  );
});
