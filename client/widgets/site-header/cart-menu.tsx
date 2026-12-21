"use client";

import { ShoppingCart01Icon } from "@hugeicons/core-free-icons";
import Image from "next/image";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { Swap } from "~/components/swap";
import { useHydrated } from "~/hooks/use-hydrated";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { CartBadge } from "~/modules/cart/components/cart-badge";
import { badgeCount, linesOf, useCart } from "~/modules/cart/queries";
import type { Cart, CartShipment } from "~/modules/cart/types";
import { withChoice } from "~/modules/products/choice";
import { Button, buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "~/ui/popover";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";

/** The cart button with its count, and what is in it on hover or click (PRD
 * §12.1, boards `HeaderMiniCart` and `…Empty`). */
export function CartMenu({ className }: { className?: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const hydrated = useHydrated();
  const { cart, isError, isFetching, refetch } = useCart();
  const count = badgeCount(cart);
  const close = () => setOpen(false);

  const state = !cart
    ? isError
      ? "error"
      : "loading"
    : linesOf(cart).length > 0
      ? "lines"
      : "empty";
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        openOnHover
        delay={120}
        closeDelay={200}
        disabled={!hydrated}
        render={
          <Button
            variant="icon"
            disabled={!hydrated}
            aria-label={
              count > 0 ? t("shell.cartWith", { count }) : t("shell.cart")
            }
            className={cn("aria-expanded:before:bg-muted", className)}
          />
        }
      >
        <Icon icon={ShoppingCart01Icon} size={21} />
        <CartBadge className="end-[3px] top-[5px]" />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-105 gap-0 overflow-hidden rounded-2xl p-0"
      >
        <Swap id={state} className="flex flex-col">
          {state === "lines" ? (
            <Lines cart={cart!} onLeave={close} />
          ) : state === "loading" ? (
            <div className="flex flex-col gap-3 p-4">
              <PopoverTitle className="sr-only">{t("cart.title")}</PopoverTitle>
              {[0, 1].map((i) => (
                <div key={i} className="flex items-center gap-3">
                  <Skeleton className="size-16 shrink-0 rounded-xl" />
                  <div className="flex flex-1 flex-col gap-2">
                    <Skeleton className="h-3.5 w-full rounded-full" />
                    <Skeleton className="h-3 w-1/2 rounded-full" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-1.5 px-6 pt-5 pb-6 text-center">
              <span className="bg-muted text-muted-foreground mb-1.5 grid size-13 place-items-center rounded-2xl">
                <Icon icon={ShoppingCart01Icon} size={24} />
              </span>
              <PopoverTitle className="font-sans text-[15px] font-bold">
                {t(state === "error" ? "cart.loadFailed" : "cart.empty")}
              </PopoverTitle>
              {state === "error" ? (
                <Button
                  variant="secondary"
                  size="sm"
                  loading={isFetching}
                  onClick={() => void refetch()}
                  className="mt-2"
                >
                  {t("auth.code.retry")}
                </Button>
              ) : (
                <>
                  <p className="text-muted-foreground mb-2.5 text-[13px] leading-normal">
                    {t("cart.emptyShort")}
                  </p>
                  <Link
                    href="/products"
                    onClick={close}
                    className={buttonVariants({
                      variant: "secondary",
                      size: "sm",
                    })}
                  >
                    <Ripple />
                    {t("home.startShopping")}
                  </Link>
                </>
              )}
            </div>
          )}
        </Swap>
      </PopoverContent>
    </Popover>
  );
}

function Lines({ cart, onLeave }: { cart: Cart; onLeave: () => void }) {
  const t = useT("cart");
  const { items, discount } = cart.totals;
  const count = badgeCount(cart);
  return (
    <>
      <div className="flex items-center gap-2 ps-[18px] pe-4 pt-4 pb-2.5">
        <PopoverTitle className="font-display flex-1 text-base font-bold">
          {t("title")}
        </PopoverTitle>
        <span className="text-muted-foreground text-[13px]">
          {t.rich("items", {
            count,
            n: () => <AnimatedNumber value={count} />,
          })}
        </span>
      </div>
      <ul className="flex max-h-[360px] [scrollbar-width:thin] flex-col overflow-y-auto overscroll-contain px-2 pb-1">
        <AnimatePresence initial={false}>
          {cart.shipments.flatMap(({ store, lines }) =>
            lines.map((line) => (
              <motion.li
                key={line.offerId}
                initial={{ height: 0 }}
                animate={{ height: "auto" }}
                exit={{ height: 0 }}
                transition={{ duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }}
                className="shrink-0 overflow-hidden"
              >
                <Row line={line} store={store} onLeave={onLeave} />
              </motion.li>
            )),
          )}
        </AnimatePresence>
      </ul>
      <div className="border-border flex flex-col gap-1 border-t px-4 pt-3 pb-4">
        <p className="flex items-baseline justify-between text-sm">
          {t("subtotal")}
          <strong className="font-price text-lg font-bold">
            <AnimatedNumber value={items - discount} money />
          </strong>
        </p>
        <p className="text-faint text-xs">{t("shippingLater")}</p>
        <div className="grid grid-cols-2 gap-2 pt-3">
          <Link
            href="/cart"
            onClick={onLeave}
            className={buttonVariants({ variant: "secondary" })}
          >
            <Ripple />
            {t("view")}
          </Link>
          <Link
            href="/checkout"
            onClick={onLeave}
            className={buttonVariants({ className: "font-semibold" })}
          >
            <Ripple />
            {t("checkout")}
          </Link>
        </div>
      </div>
    </>
  );
}

function Row({
  line,
  store,
  onLeave,
}: {
  line: CartShipment["lines"][number];
  store: CartShipment["store"];
  onLeave: () => void;
}) {
  const t = useT("cart");
  const { product, variant, offerId, qty, price, stock } = line;
  const gone = stock === 0;
  return (
    <Link
      href={withChoice(`/p/${product.id}/${product.slug}`, {
        variant: variant.id,
        offer: offerId,
      })}
      onClick={onLeave}
      className="hover:bg-muted focus-visible:ring-ring relative flex gap-3 rounded-xl p-2 transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset"
    >
      <Ripple />
      <span
        className={cn(
          "bg-muted relative size-16 shrink-0 rounded-xl",
          gone && "opacity-40 grayscale",
        )}
      >
        {product.image && (
          <Image
            src={product.image}
            alt=""
            fill
            sizes="64px"
            draggable={false}
            className="object-contain p-1.5"
          />
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
        <span className="line-clamp-2 text-[13px] leading-[1.4] font-medium">
          {product.title}
        </span>
        <span className="text-muted-foreground truncate text-xs">
          {[variant.label, t("soldBy", { name: store.name })]
            .filter(Boolean)
            .join(" · ")}
        </span>
        <span className="text-muted-foreground mt-0.5 flex items-center justify-between gap-2 text-[13px]">
          {gone ? (
            t("goneShort")
          ) : (
            <>
              <span>
                {t.rich("qty", { n: () => <AnimatedNumber value={qty} /> })}
              </span>
              <strong className="font-price text-foreground text-sm font-bold">
                <AnimatedNumber value={price * qty} money />
              </strong>
            </>
          )}
        </span>
      </span>
    </Link>
  );
}
