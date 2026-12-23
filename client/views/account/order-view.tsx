"use client";

import { RadioGroup } from "@base-ui/react/radio-group";
import {
  ArrowLeft01Icon,
  CancelCircleIcon,
  Copy01Icon,
  CreditCardIcon,
  DeliveryTruck01Icon,
  HourglassIcon,
  InformationCircleIcon,
  PackageDeliveredIcon,
  PackageIcon,
  PackageProcessIcon,
  SmartPhone01Icon,
  Store01Icon,
  Tick02Icon,
  Wallet01Icon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import Image from "next/image";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { LoadingText } from "~/components/loading-text";
import { AnimatedNumber } from "~/components/animated-number";
import { EmptyState } from "~/components/empty-state";
import { RadioRow } from "~/components/filter-controls";
import { MoreLink } from "~/components/more-link";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { StatusBadge } from "~/components/status-badge";
import { Swap } from "~/components/swap";
import { Link } from "~/i18n/navigation";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import {
  formatDate,
  formatDateTime,
  formatDayMonth,
  formatDayTime,
} from "~/lib/dates";
import { formatMoney } from "~/lib/money";
import { formatNumber, localizeDigits } from "~/lib/numbers";
import { cn } from "~/lib/utils";
import { useAddressLine } from "~/modules/addresses/queries";
import { useAddressLabel } from "~/modules/addresses/use-address-label";
import { useErrorText } from "~/modules/auth/use-error-text";
import {
  ORDER_TONE,
  SHIP_TONE,
  tabOf,
  useHoldTime,
} from "~/modules/orders/components/order-card";
import {
  useCancelOrder,
  useCancelShipment,
  useOrder,
  useRetryPayment,
} from "~/modules/orders/queries";
import {
  CANCEL_REASONS,
  type CancelReason,
  type OrderDetail,
} from "~/modules/orders/types";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import { TOAST_MS } from "~/ui/sonner";
import { PanelPage } from "~/widgets/account-shell/panel-page";

type Shipment = OrderDetail["shipments"][number];

const PANEL =
  "bg-background max-md:border-muted md:border-border min-w-0 max-md:border-t-8 md:rounded-2xl md:border";
const SIDE_HEAD =
  "md:border-border flex items-center px-4 pt-4 pb-3 text-[15px] font-bold md:min-h-[60px] md:border-b md:px-5 md:py-0 md:text-[17px]";
const SIDE_BODY = "px-4 pb-4 md:p-5";

const STEPS = [
  ["paid", CreditCardIcon],
  ["checking", PackageProcessIcon],
  ["sending", DeliveryTruck01Icon],
  ["delivered", PackageDeliveredIcon],
] as const;

/** Before it ships, and only once the order is paid (PRD §4.12). */
const cancellable = (s: Shipment) =>
  s.status === "paid" || s.status === "checking";
const wasPaid = (s: Shipment) => s.history.some((h) => h.status === "paid");

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Not allowed or not https: it can still be selected by hand.
    return false;
  }
}

/**
 * One order (PRD §12.6, boards `AccountOrder`, `AccountOrderUnpaid` and
 * `MobileAccountOrder`): a card per shipment with its 4-step progress and
 * times, the tracking number once sent, Cancel shipment while it can; the
 * address, payment and summary beside them. `order.updated` keeps it live.
 */
export function OrderView({ id }: { id: string }) {
  const t = useT("account.order");
  const td = useT("account.dashboard");
  const query = useOrder(id);
  const { data: order, isPending, isError } = query;
  const [cancelling, setCancelling] = useState<Shipment | null>(null);
  const [cancellingOrder, setCancellingOrder] = useState(false);
  const title = order ? td("order", { number: order.number }) : t("title");
  const state = isPending ? "loading" : isError ? "error" : "ready";

  return (
    <PanelPage
      title={title}
      back="/account/orders"
      heading={
        <div className="flex flex-col gap-2 max-md:hidden">
          <Link
            href="/account/orders"
            className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring -ms-1.5 inline-flex h-8 w-max items-center gap-1.5 rounded-lg ps-1.5 pe-2.5 text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2"
          >
            <Icon icon={ArrowLeft01Icon} size={18} flip />
            {t("back")}
          </Link>
          <div className="flex min-h-11 items-center justify-between gap-4">
            <div>
              <h1 className="text-[26px] font-bold">
                <LoadingText text={order && title} className="w-56" />
              </h1>
              {order ? (
                <Facts order={order} />
              ) : (
                <span className="mt-1.5 block text-sm">
                  <LoadingText text={undefined} className="w-72" />
                </span>
              )}
            </div>
            {order && <OrderStatus order={order} />}
          </div>
        </div>
      }
    >
      <Swap id={state}>
        {state === "loading" && <OrderSkeleton />}
        {state === "error" && (
          <EmptyState
            icon={PackageIcon}
            title={t("loadFailed")}
            action={
              <Button variant="secondary" onClick={() => void query.refetch()}>
                {t("retry")}
              </Button>
            }
          />
        )}
        {state === "ready" && order && (
          <>
            <div className="flex flex-wrap items-center gap-2 px-4 pt-3.5 md:hidden">
              <OrderStatus order={order} />
              <Facts order={order} />
            </div>
            {order.status === "pending_payment" && (
              <PayBanner
                order={order}
                onCancel={() => setCancellingOrder(true)}
              />
            )}
            <div className="flex flex-col max-md:mt-3.5 md:mt-5 md:grid md:grid-cols-[minmax(0,1fr)_320px] md:items-start md:gap-5">
              <div className="flex min-w-0 flex-col md:gap-5">
                {order.shipments.map((s, i) => (
                  <ShipmentCard
                    key={s.id}
                    order={order}
                    shipment={s}
                    n={i + 1}
                    onCancel={() => setCancelling(s)}
                  />
                ))}
              </div>
              <aside className="flex flex-col md:sticky md:top-6 md:gap-4">
                <AddressPanel order={order} />
                <PaymentPanel order={order} />
                <SummaryPanel order={order} />
              </aside>
            </div>
            <CancelShipmentDialog
              order={order}
              shipment={cancelling}
              onClose={() => setCancelling(null)}
            />
            <CancelOrderDialog
              order={order}
              open={cancellingOrder}
              onClose={() => setCancellingOrder(false)}
            />
          </>
        )}
      </Swap>
    </PanelPage>
  );
}

function OrderStatus({ order }: { order: OrderDetail }) {
  const t = useT("account.orders");
  const tab = tabOf(order);
  return (
    <StatusBadge tone={ORDER_TONE[tab]} live={tab === "active"}>
      {t(`status.${tab}`)}
    </StatusBadge>
  );
}

/** "Placed Dec 11, 2026 · 2 shipments · Copy number". */
function Facts({ order }: { order: OrderDetail }) {
  const t = useT("account.order");
  const locale = useLocale() as Locale;
  const [copied, setCopied] = useState(false);
  return (
    <div className="text-muted-foreground flex flex-1 flex-wrap items-center gap-2 text-[13px] md:mt-1.5 md:text-sm">
      <span>{t("placed", { date: formatDate(order.createdAt, locale) })}</span>
      <span aria-hidden className="max-md:hidden">
        ·
      </span>
      <span className="max-md:hidden">
        {t("shipments", { count: order.shipments.length })}
      </span>
      <button
        type="button"
        onClick={() => void copy(order.number).then(setCopied)}
        className="bg-muted text-badge-text hover:bg-border focus-visible:ring-ring relative inline-flex h-7 items-center gap-1 overflow-hidden rounded-lg px-2 text-[13px] font-medium transition-colors duration-200 outline-none focus-visible:ring-2 max-md:ms-auto"
      >
        <Ripple />
        <Icon icon={copied ? Tick02Icon : Copy01Icon} size={14} />
        {t(copied ? "copied" : "copyNumber")}
      </button>
    </div>
  );
}

/** Unpaid: the time left, Pay and Cancel (board `AccountOrderUnpaid`). */
function PayBanner({
  order,
  onCancel,
}: {
  order: OrderDetail;
  onCancel: () => void;
}) {
  const t = useT("account.order");
  const to = useT("account.orders");
  const locale = useLocale() as Locale;
  const errorText = useErrorText();
  const retry = useRetryPayment();
  const time = useHoldTime(order.expiresAt);
  return (
    <div
      role="status"
      className="bg-place text-place-strong flex items-center gap-3.5 rounded-[14px] px-[18px] py-4 max-md:mx-4 max-md:mt-3 max-md:flex-wrap max-md:p-3.5 md:mt-5"
    >
      <Icon icon={HourglassIcon} className="text-place-foreground shrink-0" />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-[13px] leading-[1.45] max-md:min-w-[200px] md:text-sm">
        <b className="text-foreground text-[15px] font-semibold">
          {t("payTitle")}
        </b>
        <span role="timer">
          {t.rich("payText", {
            b: () => (
              <b className="text-foreground tabular-nums" dir="ltr">
                {time}
              </b>
            ),
          })}
        </span>
      </span>
      <span className="flex gap-2 max-md:w-full max-md:[&>*]:flex-1">
        <Button
          loading={retry.isPending || retry.data?.paymentUrl !== undefined}
          onClick={() =>
            retry.mutate(order.id, {
              onSuccess: ({ paymentUrl, order: now }) => {
                if (paymentUrl) return;
                toast.info(
                  to(
                    now.status === "paid"
                      ? "paidAlready"
                      : now.paymentStatus === "processing"
                        ? "processing"
                        : "over",
                  ),
                );
              },
              onError: (error) =>
                toast.error(errorText(error), { duration: TOAST_MS.error }),
            })
          }
        >
          {to("pay", { amount: formatMoney(order.total, locale) })}
        </Button>
        <Button variant="secondary" onClick={onCancel}>
          {t("cancel")}
        </Button>
      </span>
    </div>
  );
}

function ShipmentCard({
  order,
  shipment: s,
  n,
  onCancel,
}: {
  order: OrderDetail;
  shipment: Shipment;
  n: number;
  onCancel: () => void;
}) {
  const t = useT("account.order");
  const td = useT("account.dashboard");
  const locale = useLocale() as Locale;
  const fee = formatMoney(s.shippingFee, locale);
  const paid = formatMoney(s.paid, locale);
  const cancelled = s.status === "cancelled";
  const canCancel = cancellable(s) && order.status === "paid";
  const ended = s.history.at(-1)!;
  const foot = cancelled
    ? wasPaid(s)
      ? t(s.shippingFee ? "paidWithFee" : "paid", { amount: paid, fee })
      : ""
    : canCancel
      ? t("canCancel")
      : s.status === "awaiting_payment"
        ? s.shippingFee
          ? t("fee", { fee })
          : t("freeShipping")
        : s.status === "delivered"
          ? t("deliveredFoot")
          : t("onItsWay");

  return (
    <section
      aria-label={t("shipment", {
        n: formatNumber(n, locale),
        of: formatNumber(order.shipments.length, locale),
      })}
      className={cn(PANEL, n === 1 && "max-md:border-t-0")}
    >
      <div className="md:border-border flex flex-wrap items-center gap-x-2.5 gap-y-2 px-4 pt-4 pb-2 md:gap-3 md:border-b md:px-5 md:py-4">
        <b className="text-[15px] font-bold">
          {t("shipment", {
            n: formatNumber(n, locale),
            of: formatNumber(order.shipments.length, locale),
          })}
        </b>
        <small className="text-muted-foreground flex items-center gap-1.5 text-[13px]">
          <Icon icon={Store01Icon} size={16} />
          {s.store.name}
        </small>
        <StatusBadge tone={SHIP_TONE[s.status]} className="ms-auto">
          {s.status === "awaiting_payment"
            ? t("notPaid")
            : td(`steps.${s.status}`)}
        </StatusBadge>
      </div>

      {!cancelled && s.status !== "awaiting_payment" && <Steps shipment={s} />}
      {s.tracking && <Tracking tracking={s.tracking} />}
      {(cancelled || s.status === "awaiting_payment") && (
        <p className="bg-muted text-badge-text mx-4 mt-2 mb-3.5 flex items-center gap-2.5 rounded-xl px-3.5 py-3 text-[13px] md:m-5 md:text-sm">
          <Icon
            icon={cancelled ? CancelCircleIcon : InformationCircleIcon}
            size={18}
            className="text-muted-foreground shrink-0"
          />
          <span>
            {!cancelled
              ? t("trackingLater")
              : !wasPaid(s)
                ? t("cancelledUnpaid")
                : t(
                    ended.by === "buyer"
                      ? "cancelledByYou"
                      : ended.by === "seller"
                        ? "cancelledByStore"
                        : "cancelledAuto",
                    {
                      date: formatDayMonth(ended.at, locale),
                      amount: paid,
                    },
                  )}
          </span>
        </p>
      )}

      <ul className="md:border-border flex flex-col md:border-t">
        {s.items.map((item, i) => {
          const href = `/p/${item.product.id}/${item.product.slug}`;
          return (
            <li
              key={i}
              className={cn(
                "border-border grid grid-cols-[56px_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 md:grid-cols-[64px_minmax(0,1fr)_auto] md:gap-3.5 md:px-5 md:py-3.5",
                i > 0 && "border-t",
              )}
            >
              <Link
                href={href}
                tabIndex={-1}
                aria-label={item.title}
                className="border-border relative size-14 rounded-xl border md:size-16"
              >
                <Image
                  src={item.image}
                  alt=""
                  fill
                  sizes="64px"
                  draggable={false}
                  className="rounded-xl object-contain p-1.5"
                />
              </Link>
              <div className="flex min-w-0 flex-col gap-1">
                <Link
                  href={href}
                  className="hover:text-link line-clamp-2 text-sm leading-5 font-medium transition-colors duration-200"
                >
                  {item.title}
                </Link>
                <span className="text-muted-foreground text-[13px]">
                  {item.variantLabel
                    ? t("variantQty", {
                        variant: item.variantLabel,
                        qty: formatNumber(item.qty, locale),
                      })
                    : t("qty", { qty: formatNumber(item.qty, locale) })}
                </span>
              </div>
              <div className="flex flex-col items-end gap-1.5">
                <AnimatedNumber
                  value={item.unitPrice * item.qty}
                  money
                  className="font-price text-sm font-bold md:text-[15px]"
                />
                {s.status === "delivered" && (
                  <MoreLink href={`${href}#reviews`}>{t("review")}</MoreLink>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {(foot || canCancel) && (
        <div className="border-border text-muted-foreground flex items-center justify-between gap-3 border-t px-4 pt-3 pb-4 text-[13px] md:px-5">
          <span>{foot}</span>
          {canCancel && (
            <Button variant="danger" size="sm" onClick={onCancel}>
              {t("cancelShipment")}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}

/** Paid → Checking → Sending → Delivered, with when each was reached. */
function Steps({ shipment: s }: { shipment: Shipment }) {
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

function Tracking({
  tracking,
}: {
  tracking: NonNullable<Shipment["tracking"]>;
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
    </div>
  );
}

function SidePanel({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className={PANEL}>
      <h2 className={SIDE_HEAD}>{title}</h2>
      <div
        className={cn(
          SIDE_BODY,
          "flex flex-col gap-1.5 text-sm leading-normal",
        )}
      >
        {children}
      </div>
    </section>
  );
}

function AddressPanel({ order: { address } }: { order: OrderDetail }) {
  const t = useT("account.order");
  const locale = useLocale() as Locale;
  const { title } = useAddressLabel()(address.label);
  const lineOf = useAddressLine();
  return (
    <SidePanel title={t("address")}>
      <b className="font-semibold">
        <bdi>{title}</bdi> · <bdi>{address.recipientName}</bdi>
      </b>
      <span className="text-badge-text wrap-anywhere">{lineOf(address)}</span>
      <span className="text-muted-foreground flex items-center gap-2 text-[13px]">
        <Icon icon={SmartPhone01Icon} size={16} className="text-faint" />
        <bdi dir="ltr">{localizeDigits(address.phone, locale)}</bdi>
      </span>
    </SidePanel>
  );
}

function PaymentPanel({ order }: { order: OrderDetail }) {
  const t = useT("account.order");
  const to = useT("account.orders");
  const locale = useLocale() as Locale;
  const wallet = order.paymentMethod === "wallet";
  return (
    <SidePanel title={t("payment")}>
      <b className="font-semibold">{to(wallet ? "wallet" : "card")}</b>
      <span className="text-muted-foreground flex items-center gap-2 text-[13px]">
        <Icon
          icon={wallet ? Wallet01Icon : CreditCardIcon}
          size={16}
          className="text-faint"
        />
        {order.paidAt
          ? t("paidAt", { when: formatDateTime(order.paidAt, locale) })
          : t(
              order.status === "pending_payment"
                ? "notPaidYet"
                : "neverCharged",
            )}
      </span>
      {!wallet && order.paidAt && (
        <p className="text-faint mt-1.5 flex items-start gap-1.5 text-xs leading-4">
          <Icon icon={InformationCircleIcon} size={14} className="shrink-0" />
          {t("cardNote")}
        </p>
      )}
    </SidePanel>
  );
}

function SummaryPanel({ order }: { order: OrderDetail }) {
  const t = useT("account.order");
  const { totals } = order;
  const count = order.shipments.reduce(
    (sum, s) => sum + s.items.reduce((n, i) => n + i.qty, 0),
    0,
  );
  const row = "text-badge-text flex items-center justify-between gap-3";
  return (
    <SidePanel title={t("summary")}>
      <div className="flex flex-col gap-2.5">
        <div className={row}>
          <span>{t("items", { count })}</span>
          <AnimatedNumber
            value={totals.itemsSubtotal}
            money
            className="font-price text-foreground font-bold"
          />
        </div>
        {totals.discount > 0 && (
          <div className={row}>
            <span>{t("discounts")}</span>
            <span className="font-price text-link font-bold" dir="ltr">
              −<AnimatedNumber value={totals.discount} money />
            </span>
          </div>
        )}
        <div className={row}>
          <span>{t("shipping")}</span>
          {totals.shipping ? (
            <AnimatedNumber
              value={totals.shipping}
              money
              className="font-price text-foreground font-bold"
            />
          ) : (
            <b className="text-foreground font-bold">{t("free")}</b>
          )}
        </div>
        <div className="border-border mt-1 flex items-end justify-between gap-3 border-t pt-3.5">
          <span className="text-[15px] font-semibold">{t("total")}</span>
          <AnimatedNumber
            value={totals.total}
            money
            className="font-price text-[22px] leading-none font-extrabold"
          />
        </div>
        {order.refunded > 0 && (
          <div className={row}>
            <span>{t("refunded")}</span>
            <span className="font-price text-like font-bold" dir="ltr">
              +<AnimatedNumber value={order.refunded} money />
            </span>
          </div>
        )}
      </div>
    </SidePanel>
  );
}

function CancelShipmentDialog({
  order,
  shipment,
  onClose,
}: {
  order: OrderDetail;
  shipment: Shipment | null;
  onClose: () => void;
}) {
  const t = useT("account.order");
  const locale = useLocale() as Locale;
  const errorText = useErrorText();
  const cancel = useCancelShipment();
  const [reason, setReason] = useState<CancelReason>(CANCEL_REASONS[0]);
  // The words stay while it closes.
  const [shown, setShown] = useState(shipment);
  if (shipment && shipment !== shown) {
    setShown(shipment);
    setReason(CANCEL_REASONS[0]);
  }
  const n = shown ? order.shipments.findIndex((s) => s.id === shown.id) + 1 : 1;
  const amount = formatMoney(shown?.paid ?? 0, locale);
  return (
    <ResponsiveDialog
      open={shipment !== null}
      onOpenChange={(o) => !o && onClose()}
    >
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader
          title={t("cancelTitle", { n: formatNumber(n, locale) })}
        />
        <ResponsiveDialogBody>
          <p className="text-muted-foreground text-sm leading-[1.55]">
            {t(
              order.paymentMethod === "gateway"
                ? "cancelTextCard"
                : "cancelText",
              {
                store: shown?.store.name ?? "",
                number: order.number,
                amount,
              },
            )}
          </p>
          <p id="cancel-reason" className="mt-4 mb-1 text-sm font-semibold">
            {t("reason")}
          </p>
          <RadioGroup<CancelReason>
            aria-labelledby="cancel-reason"
            value={reason}
            onValueChange={(next) => setReason(next)}
            className="flex flex-col"
          >
            {CANCEL_REASONS.map((value) => (
              // Every reason is always there to pick.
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
            loading={cancel.isPending}
            onClick={() =>
              shown &&
              cancel.mutate(
                { id: shown.id, reason },
                {
                  onSuccess: () => {
                    onClose();
                    toast.success(t("cancelled", { amount }));
                  },
                  onError: (error) =>
                    toast.error(errorText(error), { duration: TOAST_MS.error }),
                },
              )
            }
          >
            {t("cancelShipment")}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            {t("keep")}
          </Button>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

/** The unpaid order's Cancel, as on the Orders page. */
function CancelOrderDialog({
  order,
  open,
  onClose,
}: {
  order: OrderDetail;
  open: boolean;
  onClose: () => void;
}) {
  const t = useT("account.orders");
  const errorText = useErrorText();
  const cancel = useCancelOrder();
  return (
    <ResponsiveDialog open={open} onOpenChange={(o) => !o && onClose()}>
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader title={t("cancelTitle")} />
        <ResponsiveDialogBody>
          <p className="text-muted-foreground text-sm leading-[1.55]">
            {t("cancelText", { number: order.number })}
          </p>
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter confirm>
          <Button
            loading={cancel.isPending}
            onClick={() =>
              cancel.mutate(order.id, {
                onSuccess: () => {
                  onClose();
                  toast.success(t("cancelled"));
                },
                onError: (error) =>
                  toast.error(errorText(error), { duration: TOAST_MS.error }),
              })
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

function OrderSkeleton() {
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
        <div className="flex items-center gap-3">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-4 w-24" />
          <Skeleton className="ms-auto h-6 w-20 rounded-full" />
        </div>
        <div className="grid grid-cols-4 gap-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex flex-col items-center gap-2">
              <Skeleton className="size-9 rounded-full" />
              <Skeleton className="h-4 w-16" />
            </div>
          ))}
        </div>
        <div className="flex items-center gap-3.5">
          <Skeleton className="size-16 rounded-xl" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-1/3" />
          </div>
          <Skeleton className="h-5 w-16" />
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
