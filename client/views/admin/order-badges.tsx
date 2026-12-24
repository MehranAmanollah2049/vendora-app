"use client";

import { StatusBadge, type StatusTone } from "~/components/status-badge";
import { useT } from "~/i18n/use-t";
import type {
  AdminOrderRow,
  AdminShipmentRow,
  ORDER_PAYMENTS,
} from "~/modules/admin/types";
import { SHIP_TONE } from "~/modules/orders/components/order-card";

/** The board's payment pill: a cancelled order was paid and refunded. */
const PAYMENT: Record<
  AdminOrderRow["status"],
  [(typeof ORDER_PAYMENTS)[number], StatusTone]
> = {
  paid: ["paid", "ok"],
  completed: ["paid", "ok"],
  pending_payment: ["pending", "wait"],
  expired: ["expired", "off"],
  cancelled: ["refunded", "off"],
};

export function PaymentBadge({ status }: { status: AdminOrderRow["status"] }) {
  const t = useT("admin.orders.pay");
  const [label, tone] = PAYMENT[status];
  return <StatusBadge tone={tone}>{t(label)}</StatusBadge>;
}

export function ShipmentBadge({
  status,
}: {
  status: AdminShipmentRow["status"];
}) {
  const t = useT("account.dashboard.steps");
  const to = useT("admin.orders");
  // Never paid: over, as the board shows it.
  const tone = status === "awaiting_payment" ? "off" : SHIP_TONE[status];
  return (
    <StatusBadge tone={tone} live={tone === "progress"}>
      {status === "awaiting_payment" ? to("notPaid") : t(status)}
    </StatusBadge>
  );
}
