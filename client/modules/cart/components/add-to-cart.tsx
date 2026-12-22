"use client";

import { ArrowRight01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";

import { useHydrated } from "~/hooks/use-hydrated";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";

import { linesOf, useCart, useCartActions } from "../queries";
import { QtyStepper } from "./qty-stepper";

/**
 * "Add to cart", which turns into the quantity stepper in its place once the
 * offer is in the cart (PRD §12.4). The box keeps its size: `className` sizes
 * it. `compact` leaves out "In your cart · View cart" where there is no room.
 */
export function AddToCart({
  offer,
  name,
  compact = false,
  className,
  buttonClassName,
  stepperClassName,
}: {
  /** None when it is sold out. */
  offer: { id: string; price: number } | undefined;
  /** What the toast calls it. */
  name: string;
  compact?: boolean;
  className?: string;
  buttonClassName?: string;
  stepperClassName?: string;
}) {
  const t = useT();
  const hydrated = useHydrated();
  const reduce = useReducedMotion();
  const { cart } = useCart();
  const { add, setQty, remove, pendingId } = useCartActions();
  const line = linesOf(cart).find(
    (l) => l.offerId === offer?.id && l.stock > 0,
  );
  const inCart = line !== undefined;

  // The pressed button is gone: the keyboard goes on from its stand-in.
  const box = useRef<HTMLDivElement>(null);
  const pressed = useRef(false);
  useEffect(() => {
    if (!pressed.current) return;
    pressed.current = false;
    box.current
      ?.querySelector<HTMLElement>(inCart ? "[data-more]" : "[data-add]")
      ?.focus({ preventScroll: true });
  }, [inCart]);

  const from = inCart ? 1 : -1;
  return (
    <div
      ref={box}
      // `clip`, not `hidden`: focus can't scroll it. Its margin is the ring's.
      className={cn(
        "relative h-11 overflow-clip [overflow-clip-margin:4px]",
        className,
      )}
    >
      <AnimatePresence
        // Another seller or variant starts over without the slide: only
        // adding or removing this offer slides (`initial` skips the mount).
        key={offer?.id}
        initial={false}
        mode="popLayout"
        custom={from}
      >
        <motion.div
          key={String(inCart)}
          custom={from}
          variants={{
            from: (d: number) => ({ y: `${d * 120}%` }),
            at: { y: 0 },
            to: (d: number) => ({ y: `${d * -120}%` }),
          }}
          initial="from"
          animate="at"
          exit="to"
          transition={{
            duration: reduce ? 0 : 0.28,
            ease: [0.2, 0.8, 0.2, 1],
          }}
          className="flex size-full items-center justify-between gap-3"
        >
          {line ? (
            <>
              <QtyStepper
                line={line}
                onChange={(qty) => setQty(line.offerId, qty)}
                onRemove={() => {
                  pressed.current = true;
                  remove(line);
                }}
                className={cn(
                  "h-full",
                  compact ? "w-full" : "w-[108px]",
                  stepperClassName,
                )}
              />
              {!compact && (
                <span className="flex min-w-0 flex-col items-end gap-0.5 text-end text-[13px]">
                  <span className="flex items-center gap-1.5 font-semibold whitespace-nowrap">
                    <span
                      aria-hidden
                      className="bg-like text-background grid size-4 place-items-center rounded-full"
                    >
                      <Icon icon={Tick02Icon} size={11} />
                    </span>
                    {t("cart.inCart")}
                  </span>
                  <Link
                    href="/cart"
                    className="group/link text-link hover:text-link-hover focus-visible:ring-ring relative inline-flex items-center gap-0.5 rounded-sm font-medium transition-colors duration-200 outline-none before:absolute before:-inset-x-2 before:-top-1 before:-bottom-2 focus-visible:ring-2"
                  >
                    {t("cart.view")}
                    <Icon
                      icon={ArrowRight01Icon}
                      size={14}
                      flip
                      className="transition-transform duration-300 group-hover/link:translate-x-[3px] motion-reduce:transition-none rtl:group-hover/link:-translate-x-[3px]"
                    />
                  </Link>
                </span>
              )}
            </>
          ) : (
            <Button
              data-add
              disabled={!hydrated || !offer}
              loading={offer !== undefined && pendingId === offer.id}
              onClick={() => {
                if (!offer || pendingId === offer.id) return;
                pressed.current = true;
                add(offer, name);
              }}
              className={cn("h-full w-full font-semibold", buttonClassName)}
            >
              {t("product.addToCart")}
            </Button>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
