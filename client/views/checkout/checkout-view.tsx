"use client";

import {
  AlertCircleIcon,
  ArrowRight02Icon,
  SquareLock02Icon,
} from "@hugeicons/core-free-icons";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { EmptyState } from "~/components/empty-state";
import { Logo } from "~/components/logo";
import { Swap } from "~/components/swap";
import { Link, useRouter } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { session } from "~/lib/api-client";
import { useChosenPlace } from "~/modules/addresses/chosen-place";
import { useAddresses } from "~/modules/addresses/queries";
import { useMe } from "~/modules/auth/queries";
import { useErrorText } from "~/modules/auth/use-error-text";
import { changesOf, type CartChange } from "~/modules/cart/changes";
import { useCart } from "~/modules/cart/queries";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Skeleton } from "~/ui/skeleton";
import { TOAST_MS } from "~/ui/sonner";
import { Tooltip, TooltipContent, TooltipTrigger } from "~/ui/tooltip";
import { BarTotal, Summary } from "~/widgets/cart/summary";
import { AddressStep } from "~/widgets/checkout/address-step";
import { ChangedDialog } from "~/widgets/checkout/changed-dialog";
import { DeliverCard } from "~/widgets/checkout/deliver-card";
import { ShippingStep } from "~/widgets/checkout/shipping-step";
import { StepBar, type Step } from "~/widgets/checkout/step-bar";
import { BackButton } from "~/widgets/phone-bars/back-button";

/** `/checkout` (PRD §12.5, boards `Checkout`, `MobileCheckout` and their
 * `…NewAddress`, `…Shipping` and `…Changed`): one page, its steps in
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

  const empty = cart?.totals.itemCount === 0;
  useEffect(() => {
    if (signedOut) session.onSignedOut();
    else if (empty) router.replace("/cart");
  }, [signedOut, empty, router]);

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

  const next =
    step === "address"
      ? {
          ready: !!chosen,
          reason:
            addresses?.length === 0 ? t("checkout.addFirstTip") : undefined,
          onClick: () => void setStep("shipping"),
        }
      : step === "shipping"
        ? {
            ready: !!cart,
            loading: checking,
            onClick: () => void toPayment(),
          }
        : // shortcut: payment only shows where it goes, 7D adds the methods and Pay.
          undefined;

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
              <DeliverCard address={chosen} />
            ) : (
              <AddressStep chosen={chosen} />
            )}
          </Swap>
          {cart ? (
            <Summary
              cart={cart}
              note={t("checkout.codeNote")}
              // Phones have the total in the bar.
              className="max-md:hidden"
              action={
                next ? (
                  <Continue {...next}>
                    {t(
                      step === "address"
                        ? "checkout.toShipping"
                        : "checkout.toPayment",
                    )}
                    <Icon icon={ArrowRight02Icon} size={18} flip />
                  </Continue>
                ) : (
                  <></>
                )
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
      {next && (
        <div
          data-action-bar
          className="bg-background border-border fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-4 border-t px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_-12px_rgb(15_16_18/.12)] md:hidden"
        >
          {cart ? (
            <BarTotal cart={cart} />
          ) : (
            <Skeleton className="h-9 w-24 rounded-lg" />
          )}
          <Continue {...next} className="max-w-[210px] flex-1">
            {t("checkout.continue")}
          </Continue>
        </div>
      )}
      {cart && (
        <ChangedDialog
          open={asking}
          onOpenChange={setAsking}
          changes={changes}
          total={cart.totals.total}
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
        <div className="flex h-14 items-center gap-1 ps-1 pe-4 md:hidden">
          <BackButton href={BACK[step]} />
          <h1 className="text-xl font-bold">{t(`cart.steps.${step}`)}</h1>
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
  ...props
}: {
  ready: boolean;
  /** Why it is off. */
  reason?: string;
  loading?: boolean;
  onClick: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  const button = <Button size="lg" disabled={!ready} {...props} />;
  if (!reason) return button;
  return (
    <Tooltip>
      <TooltipTrigger render={button} />
      <TooltipContent>{reason}</TooltipContent>
    </Tooltip>
  );
}
