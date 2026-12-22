"use client";

import { Alert02Icon } from "@hugeicons/core-free-icons";
import Image from "next/image";

import { AnimatedNumber } from "~/components/animated-number";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogTitle,
} from "~/components/responsive-dialog";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import type { CartChange } from "~/modules/cart/changes";
import { Button, buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";

/** What the shop changed since the buyer last saw their cart, before they pay
 * (PRD §12.5, board `CheckoutChanged`). The cart already has the changes. */
export function ChangedDialog({
  open,
  onOpenChange,
  changes,
  total,
  onContinue,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  changes: CartChange[];
  total: number;
  onContinue: () => void;
}) {
  const t = useT("checkout");
  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialogContent className="sm:max-w-[460px]">
        <ResponsiveDialogBody className="gap-0 px-5 pt-7 pb-0 max-sm:pt-4 sm:px-6">
          <div className="flex flex-col items-center gap-2.5 text-center">
            <span className="bg-place text-fair-text grid size-14 place-items-center rounded-full">
              <Icon icon={Alert02Icon} size={28} />
            </span>
            <ResponsiveDialogTitle className="font-display text-foreground text-lg font-bold sm:text-xl">
              {t("changed.title")}
            </ResponsiveDialogTitle>
            <p className="text-muted-foreground text-sm leading-normal">
              {t("changed.text")}
            </p>
          </div>
          {/* None when only the shipping fee or the code's discount changed. */}
          {changes.length > 0 && (
            <ul className="border-border divide-border mt-4 divide-y rounded-[14px] border">
              {changes.map((change) => (
                <Changed key={change.line.offerId} change={change} />
              ))}
            </ul>
          )}
          <p className="mt-3.5 flex items-center justify-between gap-3 text-sm">
            {t("changed.total")}
            <strong className="font-price text-base font-extrabold">
              <AnimatedNumber value={total} money />
            </strong>
          </p>
        </ResponsiveDialogBody>
        <div className="flex shrink-0 gap-2.5 px-5 pt-5 pb-5 *:h-[46px] *:flex-1 sm:px-6 sm:pb-6">
          <Link
            href="/cart"
            className={buttonVariants({ variant: "secondary" })}
          >
            <Ripple />
            {t("changed.toCart")}
          </Link>
          <Button onClick={onContinue}>{t("continue")}</Button>
        </div>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

function Changed({
  change: { line, price, qty, gone },
}: {
  change: CartChange;
}) {
  const t = useT("checkout.changed");
  const { image, title } = line.product;
  return (
    <li className="flex items-center gap-3 px-3.5 py-3 text-sm leading-[1.4]">
      <span className="border-border relative size-11 shrink-0 rounded-[10px] border">
        {image && (
          <Image
            src={image}
            alt=""
            fill
            sizes="44px"
            draggable={false}
            className="object-contain p-1"
          />
        )}
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="truncate font-semibold">
          <bdi>{title}</bdi>
        </span>
        {gone && <span>{t("gone")}</span>}
        {price !== undefined && (
          <span>
            {t.rich(price > line.price ? "up" : "down", {
              a: () => <AnimatedNumber value={line.price} money />,
              b: () => <AnimatedNumber value={price} money />,
            })}
          </span>
        )}
        {qty !== undefined && (
          <span>
            {t.rich("fewer", {
              a: () => <AnimatedNumber value={line.qty} />,
              b: () => <AnimatedNumber value={qty} />,
            })}
          </span>
        )}
      </span>
    </li>
  );
}
