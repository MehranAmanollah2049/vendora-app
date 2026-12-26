"use client";

import {
  ArrowRight02Icon,
  DiscountTag01Icon,
  InformationCircleIcon,
} from "@hugeicons/core-free-icons";
import type { ReactNode } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { Collapse } from "~/components/collapse";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import type { Cart } from "~/modules/cart/types";
import type { Discount } from "~/modules/orders/types";
import { Button, buttonVariants } from "~/ui/button";
import { Icon, type IconSvgElement } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";

/** What it all costs (PRD §12.5). */
export function Summary({
  cart,
  code,
  action,
  note,
  className,
}: {
  cart: Cart;
  /** The discount code in use, at checkout. */
  code?: Discount;
  /** In place of the cart's Checkout button. */
  action?: ReactNode;
  /** In place of the cart's note on codes. */
  note?: string;
  className?: string;
}) {
  const t = useT("cart");
  const { itemCount, items, discount, shipping, total } = cart.totals;
  const off = code?.amount ?? 0;
  const shipments = cart.shipments.filter((s) =>
    s.lines.some((l) => l.stock > 0),
  ).length;
  return (
    <aside
      aria-label={t("summary")}
      className={cn(
        "max-md:border-muted md:below-header-6 flex flex-col gap-3 max-md:border-t-8 max-md:px-4 max-md:pt-5 max-md:pb-2 md:sticky",
        className,
      )}
    >
      <div className="border-border flex flex-col gap-3.5 md:rounded-2xl md:border md:p-5">
        <h2 className="text-[17px] font-bold ltr:tracking-[-0.02em]">
          {t("summary")}
        </h2>
        <dl className="flex flex-col gap-3.5">
          <Row
            label={t.rich("itemsRow", {
              n: () => <AnimatedNumber value={itemCount} />,
            })}
          >
            <AnimatedNumber value={items} money />
          </Row>
          <Collapse show={discount > 0}>
            <Row label={t("discounts")} className="text-link">
              <AnimatedNumber value={-discount} money />
            </Row>
          </Collapse>
          <Collapse show={!!code}>
            <Row
              label={t("codeRow", { code: code?.code ?? "" })}
              className="text-link"
            >
              <AnimatedNumber value={-off} money />
            </Row>
          </Collapse>
          <Row
            label={t.rich("shippingRow", {
              count: shipments,
              n: () => <AnimatedNumber value={shipments} />,
            })}
          >
            {shipping === 0 && shipments > 0 ? (
              t("freeShort")
            ) : (
              <AnimatedNumber value={shipping} money />
            )}
          </Row>
          <div className="border-border flex items-end justify-between gap-3 border-t pt-3.5">
            <dt className="text-[15px] font-semibold">{t("total")}</dt>
            <dd className="font-price text-2xl leading-none font-extrabold ltr:tracking-[-0.02em]">
              <AnimatedNumber value={total - off} money />
            </dd>
          </div>
        </dl>
        <Collapse show={discount + off > 0}>
          <Saving
            discount={discount + off}
            className="justify-end text-[13px]"
          />
        </Collapse>
        {action ?? (
          <Checkout count={itemCount} className="max-md:hidden">
            <Icon icon={ArrowRight02Icon} size={18} flip />
          </Checkout>
        )}
        <Fine icon={DiscountTag01Icon}>{note ?? t("codeNote")}</Fine>
      </div>
      <Fine icon={InformationCircleIcon}>{t("simulated")}</Fine>
    </aside>
  );
}

const Row = ({
  label,
  className,
  children,
}: {
  label: ReactNode;
  className?: string;
  children: ReactNode;
}) => (
  <div className="flex items-center justify-between gap-3 text-sm">
    <dt className="text-ink-hover">{label}</dt>
    <dd className={cn("font-price font-bold", className)}>{children}</dd>
  </div>
);

const Fine = ({
  icon,
  children,
}: {
  icon: IconSvgElement;
  children: ReactNode;
}) => (
  <p className="text-muted-foreground flex items-start gap-2 text-[13px] leading-[1.45] md:px-1">
    <Icon icon={icon} size={15} className="text-faint mt-0.5" />
    {children}
  </p>
);

function Saving({
  discount,
  className,
}: {
  discount: number;
  className?: string;
}) {
  const t = useT("cart");
  return (
    <p
      className={cn(
        "text-link font-price flex items-center gap-1 font-semibold",
        className,
      )}
    >
      <span>
        {t.rich("youSave", {
          n: () => <AnimatedNumber value={discount} money />,
        })}
      </span>
    </p>
  );
}

/** Nothing to buy when every line is gone. */
function Checkout({
  count,
  className,
  children,
}: {
  count: number;
  className?: string;
  children?: ReactNode;
}) {
  const t = useT("cart");
  if (count === 0) {
    return (
      <Button size="lg" disabled className={className}>
        {t("checkout")}
        {children}
      </Button>
    );
  }
  return (
    <Link
      href="/checkout"
      className={buttonVariants({ size: "lg", className })}
    >
      <Ripple />
      {t("checkout")}
      {children}
    </Link>
  );
}

/** Phones: the total and the button, around the tab bar (board `MobileCart`). */
export function CartBar({ cart }: { cart: Cart }) {
  return (
    <div
      data-cart-bar
      className="bg-background border-border fixed inset-x-0 bottom-0 z-30 h-[calc(172px+env(safe-area-inset-bottom))] border-t shadow-[0_-8px_24px_-12px_rgb(15_16_18/.12)] md:hidden"
    >
      <div className="flex h-18 items-center justify-between gap-3 px-4">
        <BarTotal cart={cart} />
        <Checkout count={cart.totals.itemCount} className="px-7" />
      </div>
    </div>
  );
}

/** The total at the start of a phone's bottom bar. */
export function BarTotal({ cart, code }: { cart: Cart; code?: Discount }) {
  const t = useT("cart");
  const off = code?.amount ?? 0;
  const discount = cart.totals.discount + off;
  const total = cart.totals.total - off;
  return (
    <div className="flex shrink-0 flex-col gap-0.5">
      <span className="text-muted-foreground text-xs leading-none">
        {t("total")}
      </span>
      <strong className="font-price text-[19px] leading-[1.1] font-extrabold">
        <AnimatedNumber value={total} money />
      </strong>
      {discount > 0 && (
        <Saving discount={discount} className="text-xs leading-none" />
      )}
    </div>
  );
}
