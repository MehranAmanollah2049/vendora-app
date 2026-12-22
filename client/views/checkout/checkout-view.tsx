"use client";

import {
  AlertCircleIcon,
  ArrowRight02Icon,
  SquareLock02Icon,
} from "@hugeicons/core-free-icons";
import { useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { AnimatedNumber } from "~/components/animated-number";
import { EmptyState } from "~/components/empty-state";
import { Logo } from "~/components/logo";
import { Swap } from "~/components/swap";
import { Link, useRouter } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { ApiError, session } from "~/lib/api-client";
import { useChosenPlace } from "~/modules/addresses/chosen-place";
import { useAddresses } from "~/modules/addresses/queries";
import { useMe } from "~/modules/auth/queries";
import { useErrorText } from "~/modules/auth/use-error-text";
import { changesOf, type CartChange } from "~/modules/cart/changes";
import { cartKeys, useCart } from "~/modules/cart/queries";
import type { Cart } from "~/modules/cart/types";
import { itemsOf, useCheckout, useDiscount } from "~/modules/orders/queries";
import type { PaymentMethod } from "~/modules/orders/types";
import { walletKeys } from "~/modules/wallet/keys";
import { useWallet } from "~/modules/wallet/queries";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Skeleton } from "~/ui/skeleton";
import { TOAST_MS } from "~/ui/sonner";
import { Tooltip, TooltipContent, TooltipTrigger } from "~/ui/tooltip";
import { BarTotal, Summary } from "~/widgets/cart/summary";
import { AddressStep } from "~/widgets/checkout/address-step";
import { ChangedDialog } from "~/widgets/checkout/changed-dialog";
import { PaymentStep } from "~/widgets/checkout/payment-step";
import { ShippingStep } from "~/widgets/checkout/shipping-step";
import { StepBar, type Step } from "~/widgets/checkout/step-bar";
import { BackButton } from "~/widgets/phone-bars/back-button";
import { PageActions } from "~/widgets/phone-bars/page-actions";

/** The code in use. Another language mounts the page anew, and must not lose
 * it. */
let keptCode: string | null = null;

/** `/checkout` (PRD §12.5, boards `Checkout`, `MobileCheckout` and their
 * `…NewAddress`, `…Shipping`, `…Payment`, `…Wallet` and `…Changed`): one page, its steps in
 * `?step=`. */
export function CheckoutView() {
  const t = useT();
  const router = useRouter();
  const signedOut = useMe().data === null;
  const { cart, isError, isFetching, refetch } = useCart();
  const addresses = useAddresses().data;
  const id = useChosenPlace("deliver_address");
  // As in the header's "Deliver to": the default stands in for no choice.
  const chosen = addresses?.find((a) => a.id === id) ?? addresses?.[0];
  const [asked, setStep] = useQueryState(
    "step",
    parseAsStringLiteral(["address", "shipping", "payment"])
      .withDefault("address")
      .withOptions({ history: "push", scroll: true }),
  );
  const step = chosen ? asked : "address";

  const client = useQueryClient();
  const cartKey = cartKeys.of(useLocale());
  const [code, setShownCode] = useState(keptCode);
  const setCode = (next: string | null) => {
    keptCode = next;
    setShownCode(next);
  };
  const discount = useDiscount(code, cart);
  const total = (cart?.totals.total ?? 0) - (discount.data?.amount ?? 0);
  const wallet = useWallet();
  const [picked, setPicked] = useState<PaymentMethod>("wallet");
  const { mutate, reset, isPending, isSuccess, variables } = useCheckout();
  /** From the press until this page is gone. */
  const paying = isPending || isSuccess;
  // The payment itself lowers the balance, which is no reason to grey it out.
  const paidByWallet = paying && variables?.paymentMethod === "wallet";
  const canUseWallet =
    paidByWallet || (!!wallet.data && wallet.data.balance >= total);
  const method = canUseWallet ? picked : "gateway";

  // What was paid for leaves the cart, which is no reason to go back to it.
  const empty = cart?.totals.itemCount === 0 && !paying;
  useEffect(() => {
    if (signedOut) session.onSignedOut();
    else if (empty) router.replace("/cart");
  }, [signedOut, empty, router]);

  useEffect(() => {
    // Back from the payment page, the browser shows this one as it was left.
    const onShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      reset();
      void client.invalidateQueries({ queryKey: cartKeys.all });
      void client.invalidateQueries({ queryKey: walletKeys.all });
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, [client, reset]);

  const errorText = useErrorText();
  const [checking, setChecking] = useState(false);
  const [changes, setChanges] = useState<CartChange[]>([]);
  const [asking, setAsking] = useState(false);

  /** Checks the cart once more: nobody gets to payment with a price or a
   * quantity they haven't seen (PRD §12.5). */
  const toPayment = async () => {
    if (checking) return;
    setChecking(true);
    const { data, error } = await refetch();
    setChecking(false);
    if (error || !data) {
      toast.error(errorText(error), { duration: TOAST_MS.error });
      return;
    }
    // Nothing is left: the effect above goes back to the cart.
    if (data.totals.itemCount === 0) return;
    const found = changesOf(cart!, data);
    setChanges(found);
    if (found.length > 0) setAsking(true);
    else void setStep("payment");
  };

  const pay = () => {
    if (paying || !cart || !chosen) return;
    mutate(
      {
        addressId: chosen.id,
        paymentMethod: method,
        items: itemsOf(cart),
        total,
        discountCode: discount.data?.code,
      },
      {
        onSuccess: ({ order, paymentUrl }) => {
          if (paymentUrl) {
            window.location.assign(paymentUrl);
            return;
          }
          keptCode = null;
          // For the next page: this one keeps showing what was paid.
          const refetchType = "none";
          void client.invalidateQueries({
            queryKey: cartKeys.all,
            refetchType,
          });
          void client.invalidateQueries({
            queryKey: walletKeys.all,
            refetchType,
          });
          router.push(`/checkout/result?order=${order.id}`);
        },
        onError: (error) => refused(error, cart),
      },
    );
  };

  /** Nothing was charged: shows why, and what is true now. */
  const refused = (error: Error, seen: Cart) => {
    const { code: reason = "", details } =
      error instanceof ApiError ? error : {};
    if (reason === "CART_CHANGED" && details?.cart) {
      const now = details.cart as Cart;
      client.setQueryData(cartKey, now);
      // The code's discount can be what changed.
      if (code) void discount.refetch();
      if (now.totals.itemCount === 0) return;
      setChanges(changesOf(seen, now));
      setAsking(true);
      return;
    }
    if (reason.startsWith("CODE_")) {
      // Asked again, its field says why.
      void discount.refetch();
      return;
    }
    if (reason === "INSUFFICIENT_FUNDS") {
      void client.invalidateQueries({ queryKey: walletKeys.all });
    }
    toast.error(
      reason === "INSUFFICIENT_FUNDS"
        ? t("checkout.pay.walletLow")
        : reason === "PAYMENT_PROVIDER_ERROR"
          ? t("checkout.pay.pageDown")
          : errorText(error),
      { duration: TOAST_MS.error },
    );
  };

  const amount = { n: () => <AnimatedNumber value={total} money /> };
  const next =
    step === "address"
      ? {
          ready: !!chosen,
          reason:
            addresses?.length === 0 ? t("checkout.addFirstTip") : undefined,
          onClick: () => void setStep("shipping"),
          label: t("checkout.toShipping"),
          short: t("checkout.continue"),
        }
      : step === "shipping"
        ? {
            ready: !!cart,
            loading: checking,
            onClick: () => void toPayment(),
            label: t("checkout.toPayment"),
            short: t("checkout.continue"),
          }
        : {
            // Never with a total that is about to change.
            ready: !!cart && !wallet.isPending && !discount.isFetching,
            loading: paying,
            onClick: pay,
            // One piece: the button's gap is for its icon, not for the words.
            label: (
              <span>
                {t.rich(
                  method === "wallet"
                    ? "checkout.pay.payWallet"
                    : "checkout.pay.pay",
                  amount,
                )}
              </span>
            ),
            short: <span>{t.rich("checkout.pay.pay", amount)}</span>,
          };

  return (
    <>
      <Header step={step} />
      <main className="mx-auto w-full max-w-[1320px] flex-1 max-md:pb-[calc(96px+env(safe-area-inset-bottom))] md:px-6 md:pt-8 md:pb-16">
        <h1 className="sr-only max-md:hidden">{t("checkout.title")}</h1>
        <div className="grid items-start md:gap-6 lg:grid-cols-[minmax(0,1fr)_340px] [&>*]:min-w-0">
          <Swap id={step}>
            {step === "shipping" && chosen ? (
              <ShippingStep address={chosen} cart={cart} />
            ) : step === "payment" && chosen ? (
              <PaymentStep
                address={chosen}
                cart={cart}
                total={total}
                wallet={wallet}
                method={method}
                onMethod={setPicked}
                code={code}
                onCode={setCode}
                discount={discount}
              />
            ) : (
              <AddressStep chosen={chosen} />
            )}
          </Swap>
          {cart ? (
            <Summary
              cart={cart}
              code={discount.data}
              note={t(
                step === "payment" ? "checkout.pay.held" : "checkout.codeNote",
              )}
              // Phones have the total in the bar, and all of it before paying.
              className={step === "payment" ? undefined : "max-md:hidden"}
              action={
                <Continue {...next} className="max-md:hidden">
                  {next.label}
                  <Icon icon={ArrowRight02Icon} size={18} flip />
                </Continue>
              }
            />
          ) : isError ? (
            <EmptyState
              size="sm"
              icon={AlertCircleIcon}
              title={t("cart.loadFailed")}
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  loading={isFetching}
                  onClick={() => void refetch()}
                >
                  {t("auth.code.retry")}
                </Button>
              }
            />
          ) : (
            <Skeleton className="h-[330px] rounded-2xl max-md:hidden" />
          )}
        </div>
      </main>
      <div
        data-action-bar
        className="bg-background border-border fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-4 border-t px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_-12px_rgb(15_16_18/.12)] md:hidden"
      >
        {cart ? (
          <BarTotal cart={cart} code={discount.data} />
        ) : (
          <Skeleton className="h-9 w-24 rounded-lg" />
        )}
        <Continue {...next} className="max-w-[210px] flex-1">
          {next.short}
        </Continue>
      </div>
      {cart && (
        <ChangedDialog
          open={asking}
          onOpenChange={setAsking}
          changes={changes}
          total={total}
          onContinue={() => {
            setAsking(false);
            void setStep("payment");
          }}
        />
      )}
    </>
  );
}

const BACK = {
  address: "/cart",
  shipping: "/checkout",
  payment: "/checkout?step=shipping",
};

function Header({ step }: { step: Exclude<Step, "cart"> }) {
  const t = useT();
  return (
    <header className="bg-background border-border max-md:sticky max-md:top-0 max-md:z-30 max-md:pt-[env(safe-area-inset-top)] md:border-b">
      <div className="mx-auto max-w-[1320px] items-center gap-6 md:grid md:h-19 md:grid-cols-[auto_minmax(0,1fr)] md:px-6 lg:grid-cols-[200px_minmax(0,1fr)_200px]">
        <Link
          href="/"
          aria-label={t("shell.homeLabel")}
          className="focus-visible:ring-ring flex w-max rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-offset-4 max-md:hidden"
        >
          <Logo size={32} />
        </Link>
        <div className="flex h-14 items-center gap-1 ps-1 pe-2 md:hidden">
          <BackButton href={BACK[step]} />
          <h1 className="text-xl font-bold">{t(`cart.steps.${step}`)}</h1>
          <div className="ms-auto flex">
            <PageActions cart={false} />
          </div>
        </div>
        <StepBar current={step} className="md:mb-0 md:max-w-[620px]" />
        <p className="text-muted-foreground flex items-center gap-1.5 justify-self-end text-[13px] max-lg:hidden">
          <Icon icon={SquareLock02Icon} size={16} className="text-ok" />
          {t("checkout.secure")}
        </p>
      </div>
    </header>
  );
}

function Continue({
  ready,
  reason,
  loading,
  onClick,
  className,
  children,
}: {
  ready: boolean;
  /** Why it is off. */
  reason?: string;
  loading?: boolean;
  onClick: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  const button = (
    <Button size="lg" disabled={!ready} {...{ loading, onClick, className }}>
      {children}
    </Button>
  );
  if (!reason) return button;
  return (
    <Tooltip>
      <TooltipTrigger render={button} />
      <TooltipContent>{reason}</TooltipContent>
    </Tooltip>
  );
}
