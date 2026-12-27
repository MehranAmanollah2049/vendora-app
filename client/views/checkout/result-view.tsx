"use client";

import {
  AlertCircleIcon,
  Cancel01Icon,
  CancelCircleIcon,
  Clock01Icon,
  DeliveryTruck01Icon,
  Loading03Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import Image from "next/image";
import { parseAsString, useQueryState } from "nuqs";
import { useEffect, useState, type CSSProperties } from "react";
import { toast } from "sonner";

import { AnimatedNumber } from "~/components/animated-number";
import { EmptyState } from "~/components/empty-state";
import { particles } from "~/components/reaction-button";
import { Swap } from "~/components/swap";
import { useNow } from "~/hooks/use-now";
import { Link, useRouter } from "~/i18n/navigation";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { ApiError } from "~/lib/api-client";
import { formatDayMonth } from "~/lib/dates";
import { localizeDigits } from "~/lib/numbers";
import { cn } from "~/lib/utils";
import { useErrorText } from "~/modules/auth/use-error-text";
import { cartKeys } from "~/modules/cart/queries";
import {
  forgetCheckout,
  useCancelOrder,
  useOrder,
  useVerify,
} from "~/modules/orders/queries";
import type { OrderDetail } from "~/modules/orders/types";
import { Button, buttonVariants } from "~/ui/button";
import { Icon, type IconSvgElement } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import { Spinner } from "~/ui/spinner";
import { TOAST_MS } from "~/ui/sonner";
import { CheckoutHeader } from "~/widgets/checkout/checkout-header";
import { LanguageAndBell } from "~/widgets/phone-bars/language-and-bell";

type Result =
  "success" | "pending" | "processing" | "failed" | "expired" | "cancelled";

/** What the order says, and for one that still waits, what the payment page
 * said. `redirect_status` is a hint for the words only: the money is what the
 * server says. */
function resultOf(order: OrderDetail, declined: boolean): Result {
  if (order.status === "paid" || order.status === "completed") return "success";
  if (order.status === "expired" || order.status === "cancelled") {
    return order.status;
  }
  // The gateway still decides: its page can't be used again.
  if (order.paymentStatus === "processing") return "processing";
  return declined ? "failed" : "pending";
}

const LOOKS: Record<Result, { icon: IconSvgElement; className: string }> = {
  success: { icon: Tick02Icon, className: "bg-best-soft text-best" },
  pending: { icon: Loading03Icon, className: "bg-brand-soft text-brand" },
  processing: { icon: Clock01Icon, className: "bg-brand-soft text-brand" },
  failed: { icon: Cancel01Icon, className: "bg-brand-soft text-link" },
  expired: { icon: Clock01Icon, className: "bg-muted text-muted-foreground" },
  cancelled: {
    icon: CancelCircleIcon,
    className: "bg-muted text-muted-foreground",
  },
};
/** Seeds each result's burst, so each looks its own. */
const RESULTS = Object.keys(LOOKS) as Result[];

/** `/checkout/result?order=…` (PRD §12.5, boards `CheckoutSuccess`,
 * `CheckoutPending`, `CheckoutFailed`, `CheckoutExpired` and their `Mobile…`):
 * where checkout and the payment page send the buyer. It follows the order
 * live, from waiting to paid. */
export function ResultView() {
  const t = useT("checkout.result");
  const [id] = useQueryState("order", parseAsString.withDefault(""));
  const [redirect] = useQueryState("redirect_status");
  const order = useOrder(id);
  const waits =
    order.data?.status === "pending_payment" &&
    order.data.paymentMethod === "gateway";
  const declined = redirect === "failed";
  const { gaveUp } = useVerify(id, waits && !declined);
  const result = order.data && resultOf(order.data, declined || gaveUp);
  const client = useQueryClient();
  const paid = result === "success";
  const ended = paid || result === "expired" || result === "cancelled";
  useEffect(() => {
    if (!ended) return;
    forgetCheckout();
    // What was paid for has left the cart, also when the live event is missed.
    if (paid) void client.invalidateQueries({ queryKey: cartKeys.all });
  }, [ended, paid, client]);

  const notFound =
    !id || (order.error instanceof ApiError && order.error.status === 404);
  return (
    <>
      <CheckoutHeader step={result === "success" ? "done" : "payment"}>
        <div className="flex h-14 items-center justify-between px-1.5 md:hidden">
          <div className="flex">
            <LanguageAndBell />
          </div>
          <Link
            href="/"
            aria-label={t("close")}
            className={buttonVariants({ variant: "icon" })}
          >
            <Ripple />
            <Icon icon={Cancel01Icon} size={22} />
          </Link>
        </div>
      </CheckoutHeader>
      <main className="flex flex-1 flex-col">
        <Swap
          id={result ?? (notFound ? "none" : order.isError ? "error" : "load")}
          className="flex flex-1 flex-col"
        >
          {order.data && result ? (
            <Done order={order.data} result={result} />
          ) : notFound || order.isError ? (
            <div className="px-4 py-16">
              <EmptyState
                icon={AlertCircleIcon}
                title={t(notFound ? "notFound" : "loadFailed")}
                action={
                  notFound ? (
                    <Link
                      href="/"
                      className={buttonVariants({ variant: "secondary" })}
                    >
                      <Ripple />
                      {t("shop")}
                    </Link>
                  ) : (
                    <Button
                      variant="secondary"
                      loading={order.isFetching}
                      onClick={() => void order.refetch()}
                    >
                      {t("retry")}
                    </Button>
                  )
                }
              />
            </div>
          ) : (
            <Loading />
          )}
        </Swap>
      </main>
    </>
  );
}

const BOX =
  "mx-auto flex w-full max-w-[560px] flex-col items-center gap-3.5 text-center";
const CARD =
  "border-border mt-2.5 w-full rounded-2xl border px-4 py-1 text-start md:px-5 md:py-1.5";
const ROW =
  "border-border flex items-center justify-between gap-4 border-t py-3 text-sm first:border-t-0";

function Done({ order, result }: { order: OrderDetail; result: Result }) {
  const t = useT("checkout.result");
  const look = LOOKS[result];
  const minutes = Math.round(
    (Date.parse(order.expiresAt) - Date.parse(order.createdAt)) / 60_000,
  );
  return (
    <>
      <div
        aria-live="polite"
        className={cn(
          BOX,
          "flex-1 px-4 pt-8 pb-6 md:flex-none md:px-6 md:pt-12 md:pb-6",
        )}
      >
        <span
          className={cn(
            "result-pop relative mb-1.5 grid size-20 place-items-center rounded-full",
            look.className,
          )}
        >
          {/* It explodes as it lands, for every result (owner, 2026-12-27);
              a new result remounts this, so it plays again. */}
          <span aria-hidden className="contents">
            <span className="result-ring" />
            {particles(RESULTS.indexOf(result) + 1, 14).map((p, i) => (
              <span
                key={i}
                className="result-particle"
                style={
                  {
                    "--x": `${p.x * 2.4}px`,
                    "--y": `${p.y * 2.4}px`,
                    "--s": `${p.size}px`,
                    "--d": `${p.duration}s`,
                    "--w": `${0.12 + p.delay}s`,
                  } as CSSProperties
                }
              />
            ))}
          </span>
          <Icon
            icon={look.icon}
            size={40}
            className={
              result === "pending"
                ? "animate-spin motion-reduce:animate-none"
                : undefined
            }
          />
        </span>
        <h1 className="font-display text-2xl leading-tight font-bold md:text-[28px]">
          {t(`${result}.title`)}
        </h1>
        <p className="text-muted-foreground max-w-[440px] text-[15px] leading-normal">
          {t(`${result}.lead`, { number: order.number, minutes })}
        </p>
        {result === "success" && <Receipt order={order} />}
        {result === "pending" && <Checklist />}
        {result === "failed" && <Held order={order} />}
      </div>
      {/* One set of buttons: under the text on desktop, in a bar at the
          bottom on phones. */}
      <Actions
        order={order}
        result={result}
        className="bg-background border-border sticky bottom-0 flex flex-col gap-2.5 border-t px-4 pt-3 pb-[calc(16px+env(safe-area-inset-bottom))] md:static md:mx-auto md:grid md:w-full md:max-w-[560px] md:grid-cols-2 md:border-0 md:px-6 md:pt-0 md:pb-16"
      />
    </>
  );
}

function Receipt({ order }: { order: OrderDetail }) {
  const t = useT("checkout.result");
  const locale = useLocale() as Locale;
  const { address } = order;
  return (
    <>
      <dl className={CARD}>
        <div className={ROW}>
          <dt className="text-muted-foreground">{t("number")}</dt>
          <dd className="font-semibold">{order.number}</dd>
        </div>
        <div className={ROW}>
          <dt className="text-muted-foreground">{t("paid")}</dt>
          <dd className="font-semibold">
            {t.rich("paidWith", {
              method: order.paymentMethod,
              n: () => <AnimatedNumber value={order.total} money />,
            })}
          </dd>
        </div>
        <div className={ROW}>
          <dt className="text-muted-foreground">{t("deliverTo")}</dt>
          <dd className="min-w-0 truncate text-end font-semibold">
            {[
              address.label,
              [address.line1, address.line2].filter(Boolean).join(", "),
            ].join(" · ")}
          </dd>
        </div>
      </dl>
      <ul className={CARD}>
        {order.shipments.map((s, i) => (
          <li
            key={s.id}
            className="border-border flex items-center gap-3 border-t py-3.5 first:border-t-0"
          >
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <b className="truncate text-sm font-semibold">
                {t("shipment", {
                  n: i + 1,
                  store: s.store.name,
                })}
              </b>
              <span className="text-best flex items-center gap-1.5 text-[13px]">
                <Icon icon={DeliveryTruck01Icon} size={14} />
                {t("arrives", { date: formatDayMonth(s.arriveBy, locale) })}
              </span>
            </span>
            <span className="flex gap-1.5">
              {s.items.map((item, j) => (
                <span
                  key={j}
                  role="img"
                  aria-label={t("thumb", { name: item.title, count: item.qty })}
                  className="border-border relative size-11 rounded-[10px] border"
                >
                  {item.image && (
                    <Image
                      src={item.image}
                      alt=""
                      fill
                      sizes="44px"
                      draggable={false}
                      className="object-contain p-1"
                    />
                  )}
                </span>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

function Checklist() {
  const t = useT("checkout.result.pending");
  const steps = [
    ["created", true],
    ["sent", true],
    ["confirming", false],
  ] as const;
  return (
    <ul className="mt-2.5 flex w-full max-w-[340px] flex-col gap-3 text-start">
      {steps.map(([key, done]) => (
        <li
          key={key}
          className="text-ink-hover flex items-center gap-2.5 text-sm"
        >
          <span
            className={cn(
              "grid size-6 shrink-0 place-items-center rounded-full",
              done ? "bg-best-soft text-best" : "bg-brand-soft text-brand",
            )}
          >
            <Icon
              icon={done ? Tick02Icon : Loading03Icon}
              size={14}
              className={
                done ? undefined : "animate-spin motion-reduce:animate-none"
              }
            />
          </span>
          {t(key)}
        </li>
      ))}
    </ul>
  );
}

/** Counts down to `expiresAt`, then asks for the order again: it has ended. */
function Held({ order }: { order: OrderDetail }) {
  const t = useT("checkout.result.failed");
  const locale = useLocale() as Locale;
  const now = useNow();
  const end = Math.floor(Date.parse(order.expiresAt) / 1000);
  const left = Math.max(0, end - (now ?? end));
  const time = localizeDigits(
    `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`,
    locale,
  );
  const over = now !== null && left === 0;
  const { refetch } = useOrder(order.id);
  useEffect(() => {
    // The expiry job's event can be late or missed.
    if (over) void refetch();
  }, [over, refetch]);
  return (
    <p
      role="timer"
      className="bg-place text-place-strong mt-1.5 flex items-center gap-2.5 rounded-xl px-4 py-3 text-start text-sm"
    >
      <Icon icon={Clock01Icon} size={18} className="text-fair-text" />
      <span>
        {t.rich("held", {
          b: () => (
            <b className="font-bold tabular-nums" dir="ltr">
              {now === null ? "\u2007:\u2007\u2007" : time}
            </b>
          ),
        })}
      </span>
    </p>
  );
}

function Actions({
  order,
  result,
  className,
}: {
  order: OrderDetail;
  result: Result;
  className: string;
}) {
  const t = useT("checkout.result");
  const router = useRouter();
  const errorText = useErrorText();
  const cancel = useCancelOrder();
  /** Which button gave up on the order: it shows the spinner. */
  const [why, setWhy] = useState<"change" | "cancel">("cancel");
  if (result === "pending") return null;

  const link = (href: string, label: string, primary = false) => (
    <Link
      key={label}
      href={href}
      className={buttonVariants({
        variant: primary ? "primary" : "secondary",
        size: "lg",
      })}
    >
      <Ripple />
      {label}
    </Link>
  );
  /** Gives up on this order, then `then`. */
  const giveUp = (reason: typeof why, then?: () => void) => {
    if (cancel.isPending) return;
    setWhy(reason);
    cancel.mutate(order.id, {
      onSuccess: then,
      onError: (error) =>
        toast.error(errorText(error), { duration: TOAST_MS.error }),
    });
  };

  return (
    <div className={className}>
      {result === "success" || result === "processing" ? (
        <>
          {link(`/account/orders/${order.id}`, t("track"), true)}
          {link("/", t("shop"))}
        </>
      ) : result === "failed" ? (
        <>
          <Button
            size="lg"
            disabled={!order.paymentUrl}
            onClick={() => window.location.assign(order.paymentUrl!)}
          >
            {t("failed.retry")}
          </Button>
          {/* Another way to pay is another order: this one lets its items go first. */}
          <Button
            variant="secondary"
            size="lg"
            loading={cancel.isPending && why === "change"}
            onClick={() =>
              giveUp("change", () => router.push("/checkout?step=payment"))
            }
          >
            {t("failed.change")}
          </Button>
        </>
      ) : (
        <>
          {link("/cart", t("toCart"), true)}
          {link("/", t("shop"))}
        </>
      )}
      {result === "failed" && (
        <button
          type="button"
          onClick={() => giveUp("cancel")}
          aria-busy={(cancel.isPending && why === "cancel") || undefined}
          className="text-muted-foreground hover:text-link focus-visible:ring-ring relative self-center rounded-lg px-2 py-1.5 text-sm font-medium underline underline-offset-3 transition-colors duration-200 outline-none focus-visible:ring-2 md:col-span-2 md:justify-self-center"
        >
          {t("failed.cancel")}
          {/* After the words, outside the button, so nothing moves. */}
          {cancel.isPending && why === "cancel" && (
            <Spinner
              size={14}
              className="absolute -end-4 top-1/2 -translate-y-1/2"
            />
          )}
        </button>
      )}
    </div>
  );
}

const Loading = () => (
  <div className={cn(BOX, "px-4 pt-8 pb-6 md:px-6 md:pt-12 md:pb-16")}>
    <Skeleton className="mb-1.5 size-20 rounded-full" />
    <Skeleton className="h-8 w-72 max-w-full" />
    <Skeleton className="h-5 w-96 max-w-full" />
    <Skeleton className="mt-2.5 h-[150px] w-full rounded-2xl" />
  </div>
);
