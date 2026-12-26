"use client";

import { RadioGroup } from "@base-ui/react/radio-group";
import {
  ArrowLeft01Icon,
  CancelCircleIcon,
  DeliveryTruck01Icon,
  Location01Icon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import Image from "next/image";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { AnimatedNumber } from "~/components/animated-number";
import { EmptyState } from "~/components/empty-state";
import { RadioRow } from "~/components/filter-controls";
import { LoadingText } from "~/components/loading-text";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { StatusBadge } from "~/components/status-badge";
import { Swap } from "~/components/swap";
import { SELLER_NAV } from "~/config/nav";
import { Link } from "~/i18n/navigation";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatDayMonth, formatDayTime } from "~/lib/dates";
import { formatMoney } from "~/lib/money";
import { formatNumber } from "~/lib/numbers";
import { cn } from "~/lib/utils";
import { useErrorText } from "~/modules/auth/use-error-text";
import { SHIP_TONE } from "~/modules/orders/components/order-card";
import {
  ShipmentSteps,
  TrackingRow,
} from "~/modules/orders/components/shipment-steps";
import {
  fetchTrackingNumber,
  useSellerShipment,
  useShipmentAction,
  type ShipmentScope,
} from "~/modules/seller/queries";
import {
  SELLER_CANCEL_REASONS,
  type SellerCancelReason,
  type SellerShipment,
} from "~/modules/seller/types";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Input } from "~/ui/input";
import { Skeleton } from "~/ui/skeleton";
import { TOAST_MS } from "~/ui/sonner";
import { Field } from "~/views/seller/sell-product-view";
import { PanelPage } from "~/widgets/account-shell/panel-page";

const PANEL =
  "bg-background max-md:border-muted md:border-border min-w-0 max-md:border-t-8 md:rounded-2xl md:border";
const HEAD =
  "md:border-border flex items-center px-4 pt-4 pb-3 text-[15px] font-bold md:min-h-[60px] md:border-b md:px-5 md:py-0 md:text-[17px]";
/** PRD §4.13.1. */
const TRACKING = /^[A-Za-z0-9 -]{6,30}$/;
export const NEXT = {
  paid: "checking",
  checking: "sending",
  sending: "delivered",
} as const;
type Open = SellerShipment["status"] & keyof typeof NEXT;
const isOpen = (status: string): status is Open => status in NEXT;

/**
 * One shipment (PRD §12.7, boards `SellerShipment`, `MobileSellerShipment`):
 * the 4 steps with their times, the tracking number (added any time before
 * it is sent, edited while it is on its way), the next-step button and
 * Cancel while it can; the items, the buyer and the money. Changes by the
 * buyer or auto-process arrive through the store channel (no timer shown,
 * PRD §4.13).
 */
export function SellerShipmentView({ id }: { id: string }) {
  const t = useT("seller.shipments");
  const query = useSellerShipment(id);
  const { data: s, isPending, isError } = query;
  const [dialog, setDialog] = useState<"sending" | "tracking" | "cancel">();
  const title = s ? t("shipment", { number: s.orderNumber }) : t("one");
  const paidLine = usePaidLine(s);
  const state = isPending ? "loading" : isError ? "error" : "ready";

  return (
    <PanelPage
      title={title}
      back={SELLER_NAV.shipments.href}
      heading={
        <div className="flex flex-col gap-2 max-md:hidden">
          <Link
            href={SELLER_NAV.shipments.href}
            className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring -ms-1.5 inline-flex h-8 w-max items-center gap-1.5 rounded-lg ps-1.5 pe-2.5 text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2"
          >
            <Icon icon={ArrowLeft01Icon} size={18} flip />
            {t("all")}
          </Link>
          <div className="flex min-h-11 items-center justify-between gap-4">
            <div>
              <h1 className="text-[26px] font-bold">
                <LoadingText text={s && title} className="w-56" />
              </h1>
              <span className="text-muted-foreground mt-1 block text-sm">
                <LoadingText text={paidLine} className="w-72" />
              </span>
            </div>
            {s && <Status shipment={s} />}
          </div>
        </div>
      }
    >
      <Swap id={state}>
        {state === "loading" && <ShipmentSkeleton />}
        {state === "error" && (
          <EmptyState
            icon={DeliveryTruck01Icon}
            title={t("loadFailed")}
            action={
              <Button variant="secondary" onClick={() => void query.refetch()}>
                {t("retry")}
              </Button>
            }
          />
        )}
        {state === "ready" && s && (
          <>
            <div className="flex flex-wrap items-center gap-2 px-4 pt-3.5 md:hidden">
              <Status shipment={s} />
              <span className="text-muted-foreground text-[13px]">
                {paidLine}
              </span>
            </div>
            <div className="flex flex-col max-md:mt-3.5 md:mt-5 md:grid md:grid-cols-[minmax(0,1fr)_320px] md:items-start md:gap-5">
              <div className="flex min-w-0 flex-col md:gap-5">
                <StatusPanel shipment={s} onDialog={setDialog} />
                <ItemsPanel shipment={s} />
              </div>
              <aside className="md:below-header-6 flex flex-col md:sticky md:gap-4">
                <section aria-label={t("buyer")} className={PANEL}>
                  <h2 className={HEAD}>{t("buyer")}</h2>
                  <div className="flex flex-col gap-1 px-4 pb-4 text-sm md:p-5">
                    <b className="font-semibold">{s.buyer.name}</b>
                    <span className="text-muted-foreground flex items-center gap-1.5 text-[13px]">
                      <Icon icon={Location01Icon} size={16} />
                      {t("shipsTo", { city: s.buyer.city })}
                    </span>
                  </div>
                </section>
                <MoneyPanel shipment={s} />
              </aside>
            </div>
            <TrackingDialog
              shipment={s}
              kind={dialog === "cancel" ? undefined : dialog}
              onClose={() => setDialog(undefined)}
            />
            <CancelDialog
              shipment={s}
              open={dialog === "cancel"}
              onClose={() => setDialog(undefined)}
            />
          </>
        )}
      </Swap>
    </PanelPage>
  );
}

function Status({ shipment: s }: { shipment: SellerShipment }) {
  const t = useT("account.dashboard.steps");
  const tone = SHIP_TONE[s.status];
  return (
    <StatusBadge tone={tone} live={tone === "progress"}>
      {t(s.status === "awaiting_payment" ? "paid" : s.status)}
    </StatusBadge>
  );
}

/** "Paid Dec 13 · Sara Ahmadi, Erbil". */
function usePaidLine(s: SellerShipment | undefined) {
  const t = useT("seller.shipments");
  const locale = useLocale() as Locale;
  return (
    s &&
    t("paidLine", {
      date: formatDayMonth(s.paidAt, locale),
      buyer: s.buyer.name,
      city: s.buyer.city,
    })
  );
}

function StatusPanel({
  shipment: s,
  onDialog,
}: {
  shipment: SellerShipment;
  onDialog: (kind: "sending" | "tracking" | "cancel") => void;
}) {
  const t = useT("seller.shipments");
  const locale = useLocale() as Locale;
  const errorText = useErrorText();
  const action = useShipmentAction(s.id);
  const open = isOpen(s.status);
  const before = s.status === "paid" || s.status === "checking";
  const ended = s.history.at(-1);
  const next = open ? NEXT[s.status as Open] : null;

  const step = () => {
    if (!next) return;
    if (next === "sending" && !s.tracking) return onDialog("sending");
    action.mutate(
      { kind: "status", status: next },
      {
        onSuccess: (after) =>
          toast.success(
            t(`toasts.${next}`, {
              amount: formatMoney(after.sellerNet, locale),
            }),
          ),
        onError: (error) =>
          toast.error(errorText(error), { duration: TOAST_MS.error }),
      },
    );
  };

  return (
    <section
      aria-label={t("status")}
      className={cn(PANEL, "max-md:border-t-0")}
    >
      <div className="md:border-border flex flex-col gap-0.5 px-4 pt-4 pb-2 md:min-h-[60px] md:justify-center md:border-b md:px-5 md:py-3">
        <h2 className="text-[15px] font-bold md:text-[17px]">{t("status")}</h2>
        <span className="text-muted-foreground text-[13px]">
          {t("statusHint")}
        </span>
      </div>

      {s.status !== "cancelled" && <ShipmentSteps shipment={s} />}
      {s.status === "cancelled" && ended && (
        <p className="bg-muted text-badge-text mx-4 mt-2 mb-3.5 flex items-center gap-2.5 rounded-xl px-3.5 py-3 text-[13px] md:m-5 md:text-sm">
          <Icon
            icon={CancelCircleIcon}
            size={18}
            className="text-muted-foreground shrink-0"
          />
          <span>
            {t(ended.by === "seller" ? "cancelledByYou" : "cancelledByBuyer", {
              date: formatDayTime(ended.at, locale),
            })}
          </span>
        </p>
      )}

      {s.tracking && s.status !== "cancelled" ? (
        <TrackingRow
          tracking={s.tracking}
          note={before ? t("preTrack") : undefined}
          action={
            open && (
              <Button
                variant="secondary"
                size="sm"
                className="me-2"
                onClick={() => onDialog("tracking")}
              >
                {t("edit")}
              </Button>
            )
          }
        />
      ) : (
        before && (
          <div className="border-border mx-4 mb-3.5 flex items-center gap-3 rounded-xl border border-dashed py-3 ps-3.5 pe-2 md:mx-5 md:mb-4">
            <span className="bg-muted grid size-9 shrink-0 place-items-center rounded-[10px]">
              <Icon icon={DeliveryTruck01Icon} size={18} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <small className="text-muted-foreground text-xs">
                {t("trackingLabel")}
              </small>
              <span className="text-badge-text text-[13px]">
                {t("trackingAddText")}
              </span>
            </span>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onDialog("tracking")}
            >
              {t("add")}
            </Button>
          </div>
        )
      )}

      {next && (
        <div className="border-border flex flex-wrap items-center gap-2 border-t px-4 py-3.5 max-md:flex-col max-md:items-stretch md:justify-end md:px-5">
          {before && (
            <Button
              variant="secondary"
              className="md:h-11"
              onClick={() => onDialog("cancel")}
            >
              {t("cancel")}
            </Button>
          )}
          <Button className="md:h-11" loading={action.isPending} onClick={step}>
            {t(`next.${next}`)}
          </Button>
        </div>
      )}
    </section>
  );
}

function ItemsPanel({ shipment: s }: { shipment: SellerShipment }) {
  const t = useT("seller.shipments");
  const to = useT("account.order");
  const locale = useLocale() as Locale;
  const count = s.items.reduce((n, i) => n + i.qty, 0);
  return (
    <section aria-label={t("items")} className={PANEL}>
      <h2 className={cn(HEAD, "gap-2")}>
        {t("items")}
        <AnimatedNumber
          value={count}
          className="pill-center bg-muted text-badge-text h-5 min-w-5 rounded-full px-1.5 text-[11px] font-bold"
        />
      </h2>
      <ul className="flex flex-col">
        {s.items.map((item, i) => (
          <li
            key={i}
            className={cn(
              "border-border grid grid-cols-[56px_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 md:grid-cols-[64px_minmax(0,1fr)_auto] md:gap-3.5 md:px-5 md:py-3.5",
              i > 0 && "border-t",
            )}
          >
            <span className="border-border relative size-14 rounded-xl border md:size-16">
              <Image
                src={item.image}
                alt=""
                fill
                sizes="64px"
                draggable={false}
                className="rounded-xl object-contain p-1.5"
              />
            </span>
            <div className="flex min-w-0 flex-col gap-1">
              <span className="line-clamp-2 text-sm leading-5 font-medium">
                {item.title}
              </span>
              <span className="text-muted-foreground text-[13px]">
                {item.variantLabel
                  ? to("variantQty", {
                      variant: item.variantLabel,
                      qty: formatNumber(item.qty, locale),
                    })
                  : to("qty", { qty: formatNumber(item.qty, locale) })}
              </span>
            </div>
            <AnimatedNumber
              value={item.unitPrice * item.qty}
              money
              className="font-price text-sm font-bold md:text-[15px]"
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

function MoneyPanel({ shipment: s }: { shipment: SellerShipment }) {
  const t = useT("seller.shipments");
  const locale = useLocale() as Locale;
  const delivered = s.history.findLast((h) => h.status === "delivered");
  const row = "text-badge-text flex items-center justify-between gap-3";
  const minus = (value: number, label: ReactNode) => (
    <div className={row}>
      <span>{label}</span>
      <span className="font-price text-link font-bold" dir="ltr">
        −<AnimatedNumber value={value} money />
      </span>
    </div>
  );
  return (
    <section aria-label={t("money")} className={PANEL}>
      <h2 className={HEAD}>{t("money")}</h2>
      <div className="flex flex-col gap-2.5 px-4 pb-4 text-sm md:p-5">
        <div className={row}>
          <span>{t("items")}</span>
          <AnimatedNumber
            value={s.subtotal}
            money
            className="font-price text-foreground font-bold"
          />
        </div>
        {s.sellerDiscount > 0 &&
          minus(s.sellerDiscount, t("code", { code: s.code ?? "" }))}
        {minus(
          s.commission,
          t("commission", {
            rate: formatNumber(s.commissionRate, locale, { style: "percent" }),
          }),
        )}
        <div className="border-border mt-1 flex items-end justify-between gap-3 border-t pt-3.5">
          <span className="text-[15px] font-semibold">{t("net")}</span>
          <AnimatedNumber
            value={s.sellerNet}
            money
            className="font-price text-[22px] leading-none font-extrabold"
          />
        </div>
        <p
          className={cn(
            "rounded-xl px-3 py-2.5 text-[13px] leading-normal",
            delivered ? "bg-best/10 text-best" : "bg-muted text-badge-text",
          )}
        >
          {s.status === "cancelled"
            ? t(
                s.history.at(-1)?.by === "seller"
                  ? "reversedByYou"
                  : "reversed",
              )
            : delivered
              ? t("released", { date: formatDayMonth(delivered.at, locale) })
              : t("pending")}
        </p>
      </div>
    </section>
  );
}

/** "Mark as sending" without a number, or Add / Edit: prefilled with the
 * saved number or a fresh one (PRD §4.13.1). */
export function TrackingDialog({
  shipment: s,
  kind,
  onClose,
  scope = "seller",
}: {
  shipment: SellerShipment;
  kind: "sending" | "tracking" | undefined;
  onClose: () => void;
  scope?: ShipmentScope;
}) {
  const t = useT("seller.shipments");
  const errorText = useErrorText();
  const action = useShipmentAction(s.id, scope);
  const [shown, setShown] = useState(kind);
  // What the shipment was when the dialog opened: a save refreshes it, and the
  // title and line must not change on the way out.
  const [was, setWas] = useState({ tracking: !!s.tracking, status: s.status });
  const [number, setNumber] = useState("");
  const [tried, setTried] = useState(false);
  if (kind && kind !== shown) {
    setShown(kind);
    setWas({ tracking: !!s.tracking, status: s.status });
    setTried(false);
    setNumber(s.tracking?.number ?? "");
    if (!s.tracking) {
      void fetchTrackingNumber(scope).then(
        (n) => setNumber((typed) => typed || n),
        () => undefined,
      );
    }
  }
  const bad = !TRACKING.test(number.trim());
  const sending = shown === "sending";
  const save = () => {
    setTried(true);
    if (bad) return;
    const trackingNumber = number.trim();
    action.mutate(
      sending
        ? { kind: "status", status: "sending", trackingNumber }
        : { kind: "tracking", trackingNumber },
      {
        onSuccess: () => {
          onClose();
          toast.success(t(sending ? "toasts.sending" : "toasts.tracking"));
        },
        onError: (error) =>
          toast.error(errorText(error), { duration: TOAST_MS.error }),
      },
    );
  };
  return (
    <ResponsiveDialog
      open={!!kind}
      onOpenChange={(o) => !o && !action.isPending && onClose()}
      onOpenChangeComplete={(isOpen) => !isOpen && setShown(undefined)}
    >
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader
          title={t(
            sending ? "next.sending" : was.tracking ? "editTitle" : "addTitle",
          )}
        />
        <ResponsiveDialogBody>
          <p className="text-muted-foreground mb-4 text-sm leading-[1.55]">
            {t(
              !sending && (was.status === "paid" || was.status === "checking")
                ? "trackingTextLater"
                : "trackingText",
            )}
          </p>
          <Field
            id="tracking-number"
            label={t("trackingLabel")}
            error={tried && bad ? t("trackingError") : undefined}
          >
            <Input
              id="tracking-number"
              dir="ltr"
              value={number}
              autoComplete="off"
              spellCheck={false}
              aria-invalid={tried && bad}
              aria-describedby="tracking-number-hint"
              onChange={(e) => setNumber(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && save()}
            />
          </Field>
          <span
            id="tracking-number-hint"
            className="text-muted-foreground mt-1.5 block text-[13px]"
          >
            {t("carrier", {
              carrier: s.tracking?.carrier ?? "Vendora Express",
            })}
          </span>
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter>
          <Button size="lg" loading={action.isPending} onClick={save}>
            {t(sending ? "next.sending" : "save")}
          </Button>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

function CancelDialog({
  shipment: s,
  open,
  onClose,
}: {
  shipment: SellerShipment;
  open: boolean;
  onClose: () => void;
}) {
  const t = useT("seller.shipments");
  const locale = useLocale() as Locale;
  const errorText = useErrorText();
  const action = useShipmentAction(s.id);
  const [reason, setReason] = useState<SellerCancelReason>(
    SELLER_CANCEL_REASONS[0],
  );
  return (
    <ResponsiveDialog open={open} onOpenChange={(o) => !o && onClose()}>
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader title={t("cancelTitle")} />
        <ResponsiveDialogBody>
          <p className="text-muted-foreground text-sm leading-[1.55]">
            {t("cancelText", { amount: formatMoney(s.refund, locale) })}
          </p>
          <p id="cancel-reason" className="mt-4 mb-1 text-sm font-semibold">
            {t("reason")}
          </p>
          <RadioGroup<SellerCancelReason>
            aria-labelledby="cancel-reason"
            value={reason}
            onValueChange={(next) => setReason(next)}
            className="flex flex-col"
          >
            {SELLER_CANCEL_REASONS.map((value) => (
              <RadioRow
                key={value}
                value={value}
                checked={reason === value}
                count={1}
                label={t(`reasons.${value}`)}
              >
                <span className="flex-1 text-start">
                  {t(`reasons.${value}`)}
                </span>
              </RadioRow>
            ))}
          </RadioGroup>
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter confirm>
          <Button
            variant="destructive"
            loading={action.isPending}
            onClick={() =>
              action.mutate(
                { kind: "cancel", reason },
                {
                  onSuccess: () => {
                    onClose();
                    toast.success(t("toasts.cancelled"));
                  },
                  onError: (error) =>
                    toast.error(errorText(error), {
                      duration: TOAST_MS.error,
                    }),
                },
              )
            }
          >
            {t("cancel")}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            {t("keep")}
          </Button>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

function ShipmentSkeleton() {
  return (
    <div
      aria-hidden
      className="flex flex-col max-md:mt-3.5 md:mt-5 md:grid md:grid-cols-[minmax(0,1fr)_320px] md:items-start md:gap-5"
    >
      <div
        className={cn(
          PANEL,
          "flex flex-col gap-5 p-4 max-md:border-t-0 md:p-5",
        )}
      >
        <Skeleton className="h-5 w-32" />
        <div className="grid grid-cols-4 gap-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex flex-col items-center gap-2">
              <Skeleton className="size-9 rounded-full" />
              <Skeleton className="h-4 w-16" />
            </div>
          ))}
        </div>
        <Skeleton className="h-16 w-full rounded-xl" />
        <div className="flex justify-end gap-2">
          <Skeleton className="h-11 w-36 rounded-xl" />
          <Skeleton className="h-11 w-40 rounded-xl" />
        </div>
      </div>
      <div className="flex flex-col md:gap-4">
        {[0, 1].map((i) => (
          <div
            key={i}
            className={cn(PANEL, "flex flex-col gap-2.5 p-4 md:p-5")}
          >
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        ))}
      </div>
    </div>
  );
}
