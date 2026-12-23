"use client";

import {
  Copy01Icon,
  CreditCardIcon,
  DeliveryTruck01Icon,
  PackageDeliveredIcon,
  PackageProcessIcon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import type { ReactNode } from "react";
import { toast } from "sonner";

import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatDayTime } from "~/lib/dates";
import { cn } from "~/lib/utils";
import type { OrderDetail } from "~/modules/orders/types";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";

type Shipment = OrderDetail["shipments"][number];

const STEPS = [
  ["paid", CreditCardIcon],
  ["checking", PackageProcessIcon],
  ["sending", DeliveryTruck01Icon],
  ["delivered", PackageDeliveredIcon],
] as const;

export async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Not allowed or not https: it can still be selected by hand.
    return false;
  }
}

/** Paid → Checking → Sending → Delivered, with when each was reached. */
export function ShipmentSteps({
  shipment: s,
}: {
  shipment: Pick<Shipment, "status" | "history">;
}) {
  const t = useT("account.dashboard");
  const locale = useLocale() as Locale;
  const at = STEPS.findIndex(([step]) => step === s.status);
  return (
    <ol
      aria-label={t(`steps.${s.status}`)}
      className="grid grid-cols-4 px-2 pt-4 pb-3.5 md:px-5 md:pt-[22px] md:pb-[18px]"
    >
      {STEPS.map(([step, icon], i) => {
        const done = i < at || s.status === "delivered";
        const on = !done && i === at;
        const reached = s.history.findLast((h) => h.status === step)?.at;
        return (
          <li
            key={step}
            aria-current={on ? "step" : undefined}
            className={cn(
              "relative flex min-w-0 flex-col items-center gap-1.5 text-center",
              i > 0 &&
                "before:absolute before:start-[calc(-50%+20px)] before:end-[calc(50%+20px)] before:top-[15px] before:h-0.5 before:rounded-full before:transition-colors before:duration-300 md:before:start-[calc(-50%+24px)] md:before:end-[calc(50%+24px)] md:before:top-[17px]",
              i > 0 && (done || on ? "before:bg-brand" : "before:bg-border"),
            )}
          >
            <span
              className={cn(
                "grid size-8 place-items-center rounded-full transition-[background-color,color,box-shadow] duration-300 md:size-9",
                done
                  ? "bg-brand-soft text-brand"
                  : on
                    ? "bg-brand text-brand-foreground ring-brand-soft ring-4"
                    : "bg-muted text-faint",
              )}
            >
              <Icon icon={icon} size={18} />
            </span>
            <b
              className={cn(
                "mt-0.5 text-[13px] md:mt-1 md:text-sm",
                done
                  ? "text-badge-text font-medium"
                  : on
                    ? "text-foreground font-semibold"
                    : "text-faint font-medium",
              )}
            >
              {t(`steps.${step}`)}
            </b>
            <small className="text-muted-foreground min-h-[18px] text-xs leading-[18px] whitespace-nowrap md:text-[13px]">
              {reached && (done || on) ? formatDayTime(reached, locale) : ""}
            </small>
          </li>
        );
      })}
    </ol>
  );
}

/** The number the buyer tracks it with, and Copy; `note` and `action` are
 * the seller's ("Shown to the buyer once it ships", Edit). */
export function TrackingRow({
  tracking,
  note,
  action,
}: {
  tracking: { number: string; carrier: string };
  note?: ReactNode;
  action?: ReactNode;
}) {
  const t = useT("account.order");
  return (
    <div className="border-border mx-4 mb-3.5 flex items-center gap-3 rounded-xl border py-3 ps-3.5 pe-1 md:mx-5 md:mb-4">
      <span className="bg-muted grid size-9 shrink-0 place-items-center rounded-[10px]">
        <Icon icon={DeliveryTruck01Icon} size={18} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <small className="text-muted-foreground text-xs">
          {t("tracking", { carrier: tracking.carrier })}
        </small>
        <b
          dir="ltr"
          className="text-[15px] font-bold tracking-[.02em] wrap-anywhere"
        >
          {tracking.number}
        </b>
        {note && <span className="text-muted-foreground text-xs">{note}</span>}
      </span>
      <Button
        variant="icon"
        aria-label={t("copyTracking")}
        onClick={() =>
          void copy(tracking.number).then(
            (ok) => ok && toast.success(t("trackingCopied")),
          )
        }
      >
        <Icon icon={Copy01Icon} size={18} />
      </Button>
      {action}
    </div>
  );
}
