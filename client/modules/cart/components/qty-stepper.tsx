"use client";

import {
  Delete02Icon,
  MinusSignIcon,
  PlusSignIcon,
} from "@hugeicons/core-free-icons";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useLocale } from "next-intl";

import { RollingText } from "~/components/rolling-text";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatNumber } from "~/lib/numbers";
import { cn } from "~/lib/utils";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Tooltip, TooltipContent, TooltipTrigger } from "~/ui/tooltip";

import { MAX_QTY } from "../guest-cart";
import type { CartLine } from "../types";

const BUTTON =
  "relative grid aspect-square h-full place-items-center rounded-[8px] transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** `[🗑/− qty +]` of a cart line (PRD §12.4, §12.5). `className` sizes it. */
export function QtyStepper({
  line,
  onChange,
  onRemove,
  className,
}: {
  line: CartLine;
  onChange: (qty: number) => void;
  onRemove: () => void;
  className?: string;
}) {
  const t = useT("cart");
  const locale = useLocale() as Locale;
  const reduce = useReducedMotion();
  const { qty, max, stock } = line;
  const last = qty === 1;
  const full = qty >= max;
  const more = (
    <button
      type="button"
      data-more
      aria-label={t("more")}
      aria-disabled={full}
      onClick={() => !full && onChange(qty + 1)}
      className={cn(
        BUTTON,
        full ? "text-faint cursor-not-allowed" : "hover:bg-muted",
      )}
    >
      {!full && <Ripple />}
      <Icon icon={PlusSignIcon} size={18} />
    </button>
  );
  return (
    <div
      role="group"
      aria-label={t("quantityOf", { name: line.product.title })}
      className={cn(
        "border-badge-border bg-background flex shrink-0 items-stretch justify-between rounded-xl border p-[3px] shadow-xs select-none",
        className,
      )}
    >
      <button
        type="button"
        aria-label={t(last ? "remove" : "less")}
        onClick={() => (last ? onRemove() : onChange(qty - 1))}
        className={cn(
          BUTTON,
          "overflow-hidden",
          last ? "text-link hover:bg-brand-soft" : "hover:bg-muted",
        )}
      >
        <Ripple />
        <AnimatePresence initial={false} mode="popLayout">
          <motion.span
            key={String(last)}
            initial={{ scale: 0, rotate: -90 }}
            animate={{ scale: 1, rotate: 0 }}
            exit={{ scale: 0, rotate: 90 }}
            transition={{ duration: reduce ? 0 : 0.2 }}
          >
            <Icon icon={last ? Delete02Icon : MinusSignIcon} size={18} />
          </motion.span>
        </AnimatePresence>
      </button>
      <span aria-live="polite" className="self-center">
        <RollingText
          text={formatNumber(qty, locale)}
          className="font-price text-[15px] leading-5 font-extrabold"
        />
      </span>
      {/* Always inside, so the button stays the same one and keeps focus. */}
      <Tooltip open={full ? undefined : false}>
        <TooltipTrigger render={more} />
        <TooltipContent>
          {stock <= MAX_QTY
            ? t("leftTip", { count: stock })
            : t("maxTip", { count: MAX_QTY })}
        </TooltipContent>
      </Tooltip>
    </div>
  );
}
