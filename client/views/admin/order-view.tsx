"use client";

import {
  ArrowLeft01Icon,
  InformationCircleIcon,
  Invoice01Icon,
  Location01Icon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import Image from "next/image";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { AnimatedNumber } from "~/components/animated-number";
import { EmptyState } from "~/components/empty-state";
import { Glide } from "~/components/glide";
import { LoadingText } from "~/components/loading-text";
import { Swap } from "~/components/swap";
import { ADMIN_NAV } from "~/config/nav";
import { Link } from "~/i18n/navigation";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatDayTime } from "~/lib/dates";
import { formatNumber } from "~/lib/numbers";
import { cn } from "~/lib/utils";
import { useAdminOrder, useAdminSummary } from "~/modules/admin/queries";
import type { AdminOrder } from "~/modules/admin/types";
import { Initials } from "~/modules/auth/components/initials";
import { useErrorText } from "~/modules/auth/use-error-text";
import {
  ShipmentSteps,
  TrackingRow,
} from "~/modules/orders/components/shipment-steps";
import { useSellerShipment, useShipmentAction } from "~/modules/seller/queries";
import { StoreLogo } from "~/modules/stores/components/store-logo";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Skeleton } from "~/ui/skeleton";
import { TOAST_MS } from "~/ui/sonner";
import { NEXT, TrackingDialog } from "~/views/seller/shipment-view";
import { PanelPage } from "~/widgets/account-shell/panel-page";

import { PaymentBadge, ShipmentBadge } from "./order-badges";

type Shipment = AdminOrder["shipments"][number];

/** A detail page's white panel and its title row (the user and store
 * pages share them). */
export const PANEL =
  "bg-background max-md:border-muted md:border-border min-w-0 max-md:border-t-8 md:rounded-2xl md:border";
export const HEAD =
  "md:border-border flex items-center gap-2.5 px-4 pt-4 pb-3 text-[15px] font-bold md:min-h-[60px] md:border-b md:px-5 md:py-0 md:text-[17px]";
const isOpen = (status: string): status is keyof typeof NEXT => status in NEXT;

/**
 * One order, read-only (PRD §12.8, boards `AdminOrder`, `MobileAdminOrder`):
 * each store's shipment with its steps, items and tracking number, the buyer
 * and the payment with Vendora's commission. Vendora's own shipment has the
 * seller's next-step button (PRD D26).
 */
export function AdminOrderView({ id }: { id: string }) {
  const t = useT("admin.orders");
  const locale = useLocale() as Locale;
  const query = useAdminOrder(id);
  const { data: o, isPending, isError } = query;
  const title = o ? t("order", { number: o.number }) : t("one");
  const line =
    o &&
    t("line", {
      date: formatDayTime(o.createdAt, locale),
      buyer: o.buyer.name,
      city: o.address.city,
    });
  const state = isPending ? "loading" : isError ? "error" : "ready";

  return (
    <PanelPage
      title={o?.number ?? t("one")}
      back={ADMIN_NAV.orders.href}
      heading={
        <div className="flex flex-col gap-2 max-md:hidden">
          <Link
            href={ADMIN_NAV.orders.href}
            className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring -ms-1.5 inline-flex h-8 w-max items-center gap-1.5 rounded-lg ps-1.5 pe-2.5 text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2"
          >
            <Icon icon={ArrowLeft01Icon} size={18} flip />
            {t("all")}
          </Link>
          <div className="flex min-h-11 items-center justify-between gap-4">
            <div>
              <h1 className="text-[26px] font-bold">
                <LoadingText text={o && title} className="w-56" />
              </h1>
              <span className="text-muted-foreground mt-1 block text-sm">
                <LoadingText text={line} className="w-72" />
              </span>
            </div>
            {o && <PaymentBadge status={o.status} />}
          </div>
        </div>
      }
    >
      <Swap id={state}>
        {state === "loading" && <OrderSkeleton />}
        {state === "error" && (
          <EmptyState
            icon={Invoice01Icon}
            title={t("loadFailedOne")}
            action={
              <Button variant="secondary" onClick={() => void query.refetch()}>
                {t("retry")}
              </Button>
            }
          />
        )}
        {state === "ready" && o && (
          <>
            <div className="flex flex-wrap items-center gap-2 px-4 pt-3.5 md:hidden">
              <PaymentBadge status={o.status} />
              <span className="text-muted-foreground text-[13px]">{line}</span>
            </div>
            <div className="flex flex-col max-md:mt-3.5 md:mt-5 md:grid md:grid-cols-[minmax(0,1fr)_320px] md:items-start md:gap-5">
              <div className="flex min-w-0 flex-col md:gap-5">
                {o.shipments.map((s, i) => (
                  <ShipmentPanel
                    key={s.id}
                    shipment={s}
                    className={cn(i === 0 && "max-md:border-t-0")}
                  />
                ))}
              </div>
              <aside className="md:below-header-6 flex flex-col md:sticky md:gap-4">
                <section aria-label={t("buyer")} className={PANEL}>
                  <h2 className={HEAD}>{t("buyer")}</h2>
                  <div className="flex items-center gap-3 px-4 pb-4 md:p-5">
                    <Initials
                      name={o.buyer.name}
                      src={o.buyer.avatarUrl}
                      className="size-10 text-xs"
                    />
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <b className="truncate text-sm font-semibold">
                        {o.buyer.name}
                      </b>
                      <span className="text-muted-foreground flex items-center gap-1 text-[13px]">
                        <Icon icon={Location01Icon} size={15} />
                        {o.address.city}
                      </span>
                    </span>
                  </div>
                </section>
                <PaymentPanel order={o} />
              </aside>
            </div>
          </>
        )}
      </Swap>
    </PanelPage>
  );
}

function ShipmentPanel({
  shipment: s,
  className,
}: {
  shipment: Shipment;
  className?: string;
}) {
  const t = useT("admin.orders");
  const to = useT("account.order");
  const locale = useLocale() as Locale;
  const auto = useAdminSummary().data?.autoProcess.enabled;
  const open = isOpen(s.status);
  return (
    <section
      aria-label={t("fromStore", { store: s.store.name })}
      className={cn(PANEL, className)}
    >
      {/* The action row leaves once it is delivered: no jump. */}
      <Glide on={s.status} className="overflow-hidden">
        <div className="md:border-border flex items-center justify-between gap-3 px-4 pt-4 pb-2 md:min-h-[60px] md:border-b md:px-5 md:py-0">
          <h2 className="flex min-w-0 items-center gap-2.5 text-[15px] font-bold md:text-[17px]">
            <StoreLogo store={s.store} size={28} />
            <span className="truncate">{s.store.name}</span>
          </h2>
          <ShipmentBadge status={s.status} />
        </div>

        {s.status !== "cancelled" && s.status !== "awaiting_payment" && (
          <ShipmentSteps shipment={s} />
        )}

        <ul className="flex flex-col">
          {s.items.map((item, i) => (
            <li
              key={i}
              className={cn(
                "border-border grid grid-cols-[48px_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 md:px-5",
                i > 0 && "border-t",
              )}
            >
              <span className="border-border relative size-12 rounded-xl border">
                <Image
                  src={item.image}
                  alt=""
                  fill
                  sizes="48px"
                  draggable={false}
                  className="rounded-xl object-contain p-1"
                />
              </span>
              <span className="flex min-w-0 flex-col gap-0.5">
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
              </span>
              <AnimatedNumber
                value={item.unitPrice * item.qty}
                money
                className="font-price text-sm font-bold"
              />
            </li>
          ))}
        </ul>

        {s.tracking && <TrackingRow tracking={s.tracking} />}

        {open &&
          (s.store.isPlatform ? (
            <VendoraStep shipment={s} />
          ) : (
            <p className="text-muted-foreground border-border flex items-center gap-2 border-t px-4 py-3.5 text-[13px] md:px-5">
              <Icon icon={InformationCircleIcon} size={16} />
              {t(auto ? "readOnlyAuto" : "readOnly", { store: s.store.name })}
            </p>
          ))}
      </Glide>
    </section>
  );
}

/** Vendora's shipment: the admin is its seller and moves it on, with the
 * seller's tracking dialog when it is sent (PRD §4.13.1). */
function VendoraStep({ shipment: s }: { shipment: Shipment }) {
  const t = useT("admin.orders");
  const ts = useT("seller.shipments");
  const errorText = useErrorText();
  const { data: own } = useSellerShipment(s.id, "vendora");
  const action = useShipmentAction(s.id, "vendora");
  const [dialog, setDialog] = useState<"sending">();
  const next = isOpen(s.status) ? NEXT[s.status] : null;
  if (!next) return null;

  const step = () => {
    if (!own) return;
    if (next === "sending" && !own.tracking) return setDialog("sending");
    action.mutate(
      { kind: "status", status: next },
      {
        onSuccess: () => toast.success(t(`toasts.${next}`)),
        onError: (error) =>
          toast.error(errorText(error), { duration: TOAST_MS.error }),
      },
    );
  };

  return (
    <div className="border-border flex items-center gap-3 border-t px-4 py-3.5 max-md:flex-col max-md:items-stretch md:px-5">
      <span className="text-muted-foreground flex-1 text-[13px]">
        {t("yours")}
      </span>
      <Button
        size="sm"
        loading={action.isPending}
        aria-disabled={!own}
        onClick={step}
        className="max-md:h-11"
      >
        {ts(`next.${next}`)}
      </Button>
      {own && (
        <TrackingDialog
          shipment={own}
          kind={dialog}
          scope="vendora"
          onClose={() => setDialog(undefined)}
        />
      )}
    </div>
  );
}

function PaymentPanel({ order: o }: { order: AdminOrder }) {
  const t = useT("admin.orders");
  const row = "text-badge-text flex items-center justify-between gap-3";
  const money = (value: number, className?: string): ReactNode => (
    <AnimatedNumber
      value={value}
      money
      className={cn("font-price text-foreground font-bold", className)}
    />
  );
  return (
    <section aria-label={t("payment")} className={PANEL}>
      <h2 className={cn(HEAD, "justify-between")}>
        {t("payment")}
        <span className="text-muted-foreground text-[13px] font-medium">
          {t(`method.${o.paymentMethod}`)}
        </span>
      </h2>
      <div className="flex flex-col gap-2.5 px-4 pb-4 text-sm md:p-5">
        <div className={row}>
          <span>{t("items")}</span>
          {money(o.totals.itemsSubtotal)}
        </div>
        <div className={row}>
          <span>{t("shipping")}</span>
          {o.totals.shipping ? (
            money(o.totals.shipping)
          ) : (
            <b className="text-foreground font-semibold">{t("free")}</b>
          )}
        </div>
        {o.totals.discount > 0 && (
          <div className={row}>
            <span>{t("discount")}</span>
            <span className="font-price text-link font-bold" dir="ltr">
              −<AnimatedNumber value={o.totals.discount} money />
            </span>
          </div>
        )}
        <div className="border-border mt-1 flex items-end justify-between gap-3 border-t pt-3.5">
          <span className="text-[15px] font-semibold">{t("total")}</span>
          {money(o.totals.total, "text-[22px] leading-none font-extrabold")}
        </div>
        <div className={cn(row, "bg-muted mt-1 rounded-xl px-3 py-2.5")}>
          <span className="text-[13px]">{t("commission")}</span>
          {money(o.commission)}
        </div>
      </div>
    </section>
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
        <div className="flex items-center justify-between">
          <Skeleton className="h-6 w-36" />
          <Skeleton className="h-6 w-20 rounded-full" />
        </div>
        <div className="grid grid-cols-4 gap-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex flex-col items-center gap-2">
              <Skeleton className="size-9 rounded-full" />
              <Skeleton className="h-4 w-16" />
            </div>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <Skeleton className="size-12 rounded-xl" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-3.5 w-24" />
          </div>
          <Skeleton className="h-4 w-14" />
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
