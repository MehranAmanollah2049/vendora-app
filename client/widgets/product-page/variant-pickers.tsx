"use client";

import { Tick02Icon } from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import { useId, type ReactElement } from "react";

import { useHydrated } from "~/hooks/use-hydrated";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { localizeDigits } from "~/lib/numbers";
import { cn } from "~/lib/utils";
import { variantFor } from "~/modules/products/choice";
import type { ProductDetail, ProductVariant } from "~/modules/products/types";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Tooltip, TooltipContent, TooltipTrigger } from "~/ui/tooltip";

/** Dark enough for a white tick? */
const isDark = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return r! * 0.299 + g! * 0.587 + b! * 0.114 < 160;
};

const RING =
  "has-focus-visible:ring-ring has-focus-visible:ring-2 has-focus-visible:ring-offset-2";

/** One line per axis, the value only (PRD §12.4). A pick never changes a
 * size: the ring is a shadow and the tick is always there. */
export function VariantPickers({
  product,
  variant,
  onPick,
}: {
  product: ProductDetail;
  variant: ProductVariant;
  onPick: (variant: ProductVariant) => void;
}) {
  const t = useT("product");
  const locale = useLocale() as Locale;
  const hydrated = useHydrated();
  const id = useId();
  return product.axes.map(({ key, name, type, options }, axis) => {
    const chosen = options.find((o) => o.value === variant.attrs[key]);
    const isColor = type === "color";
    return (
      <div key={key} className="flex flex-col gap-2">
        <span
          id={`${id}${key}`}
          className="flex items-center gap-1.5 text-[13px] leading-5 font-semibold"
        >
          {isColor ? (
            <>
              {name}:
              <span className="text-muted-foreground font-normal">
                {chosen && localizeDigits(chosen.label, locale)}
              </span>
              {chosen?.hex && (
                <span
                  aria-hidden
                  style={{ backgroundColor: chosen.hex }}
                  className="size-3 rounded-full shadow-[inset_0_0_0_1px_rgb(15_16_18/0.14)] transition-colors duration-250"
                />
              )}
            </>
          ) : (
            name
          )}
        </span>
        <div
          role="radiogroup"
          aria-labelledby={`${id}${key}`}
          className="flex flex-wrap gap-2"
        >
          {options.map(({ value, label, hex }) => {
            const on = value === variant.attrs[key];
            const to = variantFor(product, variant, axis, value);
            const off = !to;
            const text = localizeDigits(label, locale);
            const input = (
              <input
                type="radio"
                name={`${id}${key}`}
                aria-label={text}
                checked={on}
                disabled={!hydrated || off}
                onChange={() => to && onPick(to)}
                className="absolute size-px opacity-0"
              />
            );
            const hint = off ? t("outOfStock") : isColor ? text : undefined;
            return (
              <Hint
                key={value}
                text={off && isColor ? `${text}: ${t("outOfStock")}` : hint}
              >
                {isColor && hex ? (
                  <label
                    className={cn(
                      "relative grid size-7 place-items-center rounded-full transition-shadow duration-250 before:absolute before:-inset-1 max-md:before:-inset-y-2",
                      RING,
                      on
                        ? "shadow-[0_0_0_2px_var(--color-brand)]"
                        : "shadow-[0_0_0_1px_var(--color-badge-border)]",
                      off
                        ? "cursor-not-allowed"
                        : "cursor-pointer not-has-checked:hover:shadow-[0_0_0_1px_var(--color-faint)]",
                    )}
                  >
                    {input}
                    <span
                      aria-hidden
                      style={{ backgroundColor: hex }}
                      className={cn(
                        "grid size-[22px] place-items-center rounded-full shadow-[inset_0_0_0_1px_rgb(15_16_18/0.12)]",
                        isDark(hex) ? "text-background" : "text-foreground",
                        off && !on && "opacity-30",
                      )}
                    >
                      <Icon
                        icon={Tick02Icon}
                        size={12}
                        className={cn(
                          "transition-[scale] duration-350 ease-[cubic-bezier(.34,1.56,.64,1)] motion-reduce:transition-none [&_path]:stroke-[2.25] [&_path]:transition-[stroke-dashoffset] [&_path]:duration-350 [&_path]:[stroke-dasharray:22] motion-reduce:[&_path]:transition-none",
                          on
                            ? "[&_path]:[stroke-dashoffset:0]"
                            : "scale-0 [&_path]:[stroke-dashoffset:22]",
                        )}
                      />
                    </span>
                  </label>
                ) : (
                  <label
                    className={cn(
                      "relative inline-flex h-[30px] items-center rounded-md border px-3 text-[13px] leading-none font-medium transition-[border-color,box-shadow] duration-200 before:absolute before:-inset-1 max-md:before:-inset-y-[7px]",
                      RING,
                      on
                        ? "border-brand shadow-[inset_0_0_0_1px_var(--color-brand)]"
                        : "border-badge-border",
                      off
                        ? "bg-muted text-faint cursor-not-allowed line-through"
                        : "cursor-pointer",
                      !off && !on && "hover:border-faint",
                    )}
                  >
                    {!off && <Ripple />}
                    {input}
                    <span>{text}</span>
                  </label>
                )}
              </Hint>
            );
          })}
        </div>
      </div>
    );
  });
}

function Hint({
  text,
  children,
}: {
  text: string | undefined;
  children: ReactElement;
}) {
  if (!text) return children;
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent>{text}</TooltipContent>
    </Tooltip>
  );
}
