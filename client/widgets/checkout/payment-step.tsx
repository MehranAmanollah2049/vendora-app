"use client";

import {
  Cancel01Icon,
  CheckmarkCircle02Icon,
  CreditCardIcon,
  DeliveryTruck01Icon,
  InformationCircleIcon,
  Location01Icon,
  Wallet01Icon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import { useId, useState, type ReactNode } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { Collapse } from "~/components/collapse";
import { FieldError } from "~/components/field-error";
import { Swap } from "~/components/swap";
import { Link } from "~/i18n/navigation";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { ApiError } from "~/lib/api-client";
import { formatMoney } from "~/lib/money";
import { formatNumber, INTL_LOCALE } from "~/lib/numbers";
import { cn } from "~/lib/utils";
import { useAddressLine } from "~/modules/addresses/queries";
import type { Address } from "~/modules/addresses/types";
import { useErrorText } from "~/modules/auth/use-error-text";
import type { Cart } from "~/modules/cart/types";
import type { useDiscount } from "~/modules/orders/queries";
import type { Discount, PaymentMethod } from "~/modules/orders/types";
import type { useWallet } from "~/modules/wallet/queries";
import { Button } from "~/ui/button";
import { Icon, type IconSvgElement } from "~/ui/icon";
import { Input } from "~/ui/input";
import { Skeleton } from "~/ui/skeleton";
import { arrivalOf } from "~/widgets/cart/shipment";

import { DeliverTo, StepLink } from "./deliver-card";

const BLOCK =
  "max-md:not-first:border-muted md:border-border px-4 py-5 max-md:not-first:border-t-8 md:rounded-2xl md:border md:p-5";
const TITLE = "text-lg leading-tight font-bold ltr:tracking-[-0.02em]";

/** How it is paid (PRD §12.5, boards `CheckoutPayment`, `CheckoutWallet`,
 * `MobileCheckoutPayment`). */
export function PaymentStep({
  address,
  cart,
  total,
  wallet,
  method,
  onMethod,
  code,
  onCode,
  discount,
}: {
  address: Address;
  cart: Cart | undefined;
  /** To pay, the code taken off. */
  total: number;
  wallet: ReturnType<typeof useWallet>;
  method: PaymentMethod;
  onMethod: (method: PaymentMethod) => void;
  code: string | null;
  onCode: (code: string | null) => void;
  discount: ReturnType<typeof useDiscount>;
}) {
  const t = useT("checkout.pay");
  const ready = !!cart && !wallet.isPending;
  return (
    <div className="flex flex-col md:gap-4">
      <section aria-labelledby="pay-how" className={BLOCK}>
        <h2 id="pay-how" className={`${TITLE} mb-4`}>
          {t("how")}
        </h2>
        <Swap id={ready ? "ready" : "loading"}>
          {ready ? (
            <Methods
              balance={wallet.data?.balance}
              total={total}
              method={method}
              onMethod={onMethod}
            />
          ) : (
            <div className="flex flex-col gap-3">
              <Skeleton className="h-[82px] rounded-[14px]" />
              <Skeleton className="h-[82px] rounded-[14px]" />
            </div>
          )}
        </Swap>
      </section>
      <section aria-labelledby="pay-code" className={BLOCK}>
        <h2 id="pay-code" className={`${TITLE} mb-3`}>
          {t("code")}
        </h2>
        <Swap id={discount.data ? "applied" : "form"}>
          {discount.data ? (
            <Applied discount={discount.data} onRemove={() => onCode(null)} />
          ) : (
            <CodeForm
              code={code}
              busy={discount.isFetching}
              error={discount.error}
              onApply={(typed) =>
                typed === code ? void discount.refetch() : onCode(typed)
              }
            />
          )}
        </Swap>
      </section>
      <Review address={address} cart={cart} />
    </div>
  );
}

function Methods({
  balance,
  total,
  method,
  onMethod,
}: {
  /** `undefined`: it couldn't be read. */
  balance: number | undefined;
  total: number;
  method: PaymentMethod;
  onMethod: (method: PaymentMethod) => void;
}) {
  const t = useT();
  const group = useId();
  const enough = balance !== undefined && balance >= total;
  const amount = () => <AnimatedNumber value={balance ?? 0} money />;
  return (
    <div
      role="radiogroup"
      aria-labelledby="pay-how"
      className="flex flex-col gap-3"
    >
      <Method
        group={group}
        icon={Wallet01Icon}
        title={t("home.wallet")}
        checked={method === "wallet"}
        disabled={!enough}
        onPick={() => onMethod("wallet")}
        end={
          balance !== undefined && (
            <span className="flex flex-col items-end gap-0.5 max-md:hidden">
              <span className="font-price text-sm font-bold">{amount()}</span>
              <span className="text-muted-foreground text-xs font-medium">
                {t("home.balance")}
              </span>
            </span>
          )
        }
      >
        {balance === undefined ? (
          t("checkout.pay.walletFailed")
        ) : (
          <>
            <span className="max-md:hidden">
              {t(enough ? "checkout.pay.walletOk" : "checkout.pay.walletLow")}
            </span>
            <span className="md:hidden">
              {t.rich(
                enough
                  ? "checkout.pay.walletOkShort"
                  : "checkout.pay.walletLowShort",
                { n: amount },
              )}
            </span>
          </>
        )}
      </Method>
      <Collapse show={balance !== undefined && !enough}>
        <p className="text-fair-text -mt-0.5 flex items-start gap-2 px-0.5 text-[13px] leading-normal md:-mt-1">
          <Icon icon={InformationCircleIcon} size={16} className="mt-0.5" />
          <span>
            {t.rich("checkout.pay.short", {
              n: () => (
                <AnimatedNumber
                  value={Math.max(0, total - (balance ?? 0))}
                  money
                />
              ),
            })}{" "}
            <Link
              href="/account/wallet"
              className="text-link hover:text-link-hover focus-visible:ring-ring rounded-lg font-medium whitespace-nowrap transition-colors duration-200 outline-none focus-visible:ring-2"
            >
              {t("checkout.pay.topUp")}
            </Link>
          </span>
        </p>
      </Collapse>
      <Method
        group={group}
        icon={CreditCardIcon}
        title={t("checkout.pay.card")}
        checked={method === "gateway"}
        onPick={() => onMethod("gateway")}
      >
        <span className="max-md:hidden">{t("checkout.pay.cardText")}</span>
        <span className="md:hidden">{t("checkout.pay.cardShort")}</span>
      </Method>
    </div>
  );
}

/** One way to pay. The radio is first on desktop and last on phones. */
function Method({
  group,
  icon,
  title,
  checked,
  disabled,
  onPick,
  end,
  children,
}: {
  group: string;
  icon: IconSvgElement;
  title: string;
  checked: boolean;
  disabled?: boolean;
  onPick: () => void;
  end?: ReactNode;
  children: ReactNode;
}) {
  return (
    <label className="group/pay border-badge-border has-checked:border-brand has-focus-visible:ring-ring not-has-disabled:hover:border-faint/50 not-has-disabled:has-checked:hover:border-brand has-disabled:bg-muted/50 flex cursor-pointer items-center gap-3 rounded-[14px] border p-3.5 transition-[border-color,box-shadow,background-color] duration-200 has-checked:shadow-[0_0_0_1px_var(--color-brand)] has-focus-visible:ring-2 has-focus-visible:ring-offset-2 has-disabled:cursor-not-allowed md:gap-3.5 md:p-4">
      <input
        type="radio"
        name={group}
        checked={checked}
        disabled={disabled}
        onChange={onPick}
        className="peer sr-only"
      />
      <span
        aria-hidden
        className="border-faint/50 peer-checked:border-brand peer-disabled:bg-muted size-5 shrink-0 rounded-full border-2 transition-[border-color,border-width] duration-200 peer-checked:border-[6px] max-md:order-last"
      />
      <span className="bg-muted text-ink-hover grid size-10 shrink-0 place-items-center rounded-xl">
        <Icon icon={icon} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span
          className={cn(
            "text-[15px] leading-5 font-semibold",
            disabled && "text-muted-foreground",
          )}
        >
          {title}
        </span>
        <span className="text-muted-foreground text-[13px] leading-[1.45] md:text-sm">
          {children}
        </span>
      </span>
      {end}
    </label>
  );
}

/** A code to type and Apply, with why it can't be used; also on an unpaid
 * order's page. */
export function CodeForm({
  code,
  busy: isFetching,
  error,
  onApply,
}: {
  /** The code tried last. */
  code: string | null;
  busy: boolean;
  error: Error | null;
  onApply: (code: string) => void;
}) {
  const t = useT("checkout.pay");
  const reasonOf = useCodeError();
  const [text, setText] = useState(code ?? "");
  const [empty, setEmpty] = useState(false);
  // Typing again takes the message away.
  const [edited, setEdited] = useState(false);
  const message = empty
    ? t("errors.empty")
    : error && !isFetching && !edited
      ? reasonOf(error)
      : undefined;
  const id = useId();
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (isFetching) return;
        const typed = text.trim().toUpperCase();
        setEmpty(!typed);
        setEdited(false);
        if (!typed) return;
        onApply(typed);
      }}
    >
      <div className="flex gap-2">
        <Input
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setEmpty(false);
            setEdited(true);
          }}
          maxLength={40}
          placeholder={t("enterCode")}
          aria-label={t("code")}
          aria-invalid={!!message}
          aria-describedby={message ? id : undefined}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          className="flex-1 font-medium uppercase placeholder:font-normal placeholder:tracking-normal placeholder:normal-case ltr:tracking-[.04em]"
        />
        <Button type="submit" variant="secondary" loading={isFetching}>
          {t("apply")}
        </Button>
      </div>
      <FieldError id={id} message={message} />
    </form>
  );
}

/** Why a code can't be used (PRD §4.14). */
function useCodeError() {
  const t = useT("checkout.pay.errors");
  const locale = useLocale() as Locale;
  const errorText = useErrorText();
  return (error: Error): string => {
    if (!(error instanceof ApiError)) return errorText(error);
    switch (error.code) {
      case "CODE_NOT_FOUND":
      case "CODE_EXPIRED":
      // No longer than a code can be.
      case "VALIDATION_ERROR":
        return t("notFound");
      case "CODE_NOT_STARTED":
        return t("notStarted");
      case "CODE_USED_UP":
        return t("usedUp");
      case "CODE_USER_LIMIT":
        return t("userLimit");
      case "CODE_NO_ELIGIBLE_ITEMS":
        return t("noItems");
      // An unpaid order's page took a payment meanwhile.
      case "PAYMENT_STARTED":
        return t("paying");
      case "CODE_MIN_SUBTOTAL":
        return t("minSubtotal", {
          amount: formatMoney(Number(error.details?.missing), locale),
        });
      default:
        return errorText(error);
    }
  };
}

function Applied({
  discount: { code, amount, type, value, maxDiscount, itemCount, storeName },
  onRemove,
}: {
  discount: Discount;
  onRemove: () => void;
}) {
  const t = useT("checkout.pay");
  const locale = useLocale() as Locale;
  const off =
    type === "percent"
      ? formatNumber(value / 100, locale, { style: "percent" })
      : formatMoney(value, locale);
  return (
    <div role="status" className="flex min-h-11 items-center gap-2.5">
      <Icon icon={CheckmarkCircle02Icon} className="text-ok" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-sm font-semibold">
          {t.rich("applied", {
            code,
            n: () => <AnimatedNumber value={-amount} money />,
          })}
        </p>
        <p className="text-muted-foreground text-xs">
          {[
            t(storeName ? "scopeStore" : "scope", {
              off,
              count: itemCount,
              store: storeName ?? "",
            }),
            maxDiscount !== null &&
              t("upTo", { amount: formatMoney(maxDiscount, locale) }),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      <Button
        variant="icon"
        aria-label={t("removeCode")}
        onClick={onRemove}
        className="text-muted-foreground -me-2.5"
      >
        <Icon icon={Cancel01Icon} size={16} />
      </Button>
    </div>
  );
}

/** Where it goes and when, with the ways back. */
function Review({
  address,
  cart,
}: {
  address: Address;
  cart: Cart | undefined;
}) {
  const t = useT();
  const locale = useLocale() as Locale;
  const lineOf = useAddressLine();
  const shipments =
    cart?.shipments.filter((s) => s.lines.some((l) => l.stock > 0)) ?? [];
  const days = [...new Set(shipments.map((s) => s.shipsInDays))]
    .sort((a, b) => a - b)
    .map((d) => arrivalOf(d, locale));
  return (
    <section
      aria-label={t("checkout.pay.details")}
      className={`${BLOCK} divide-border divide-y`}
    >
      <ReviewRow
        icon={Location01Icon}
        title={<DeliverTo label={address.label} />}
        text={lineOf(address)}
        link={<StepLink href="/checkout">{t("checkout.change")}</StepLink>}
      />
      {cart ? (
        <ReviewRow
          icon={DeliveryTruck01Icon}
          title={
            <span className="text-muted-foreground text-sm leading-5">
              {t.rich("checkout.pay.shipments", {
                count: shipments.length,
                n: () => <AnimatedNumber value={shipments.length} />,
              })}
              {" · "}
              {t.rich("cart.items", {
                count: cart.totals.itemCount,
                n: () => <AnimatedNumber value={cart.totals.itemCount} />,
              })}
            </span>
          }
          text={t("checkout.pay.arriving", {
            dates: new Intl.ListFormat(INTL_LOCALE[locale]).format(days),
          })}
          link={
            <StepLink href="/checkout?step=shipping">
              {t("checkout.pay.view")}
            </StepLink>
          }
        />
      ) : (
        <div className="pt-3">
          <Skeleton className="h-11 rounded-xl" />
        </div>
      )}
    </section>
  );
}

const ReviewRow = ({
  icon,
  title,
  text,
  link,
}: {
  icon: IconSvgElement;
  title: ReactNode;
  text: string;
  link: ReactNode;
}) => (
  <div className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
    <span className="bg-muted text-ink-hover grid size-10 shrink-0 place-items-center rounded-xl">
      <Icon icon={icon} />
    </span>
    <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
      <p className="text-[15px] leading-5 font-semibold">{title}</p>
      <p className="text-muted-foreground text-sm leading-[1.45] wrap-anywhere">
        {text}
      </p>
    </div>
    {link}
  </div>
);
