"use client";

import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { cva, type VariantProps } from "class-variance-authority";
import { useRef, type PointerEvent, type ReactNode } from "react";

import { cn } from "~/lib/utils";

import { Icon } from "./icon";
import { Spinner } from "./spinner";

// The button variants of PRD §14.6. Every hover is a fill change, never an
// underline. Pressing shows only a ripple from the pointer (owner,
// 2026-12-15): no scale, fill or shadow change on `:active`.
const buttonVariants = cva(
  [
    "group/button relative inline-flex shrink-0 items-center justify-center gap-2 font-medium whitespace-nowrap outline-none select-none",
    "transition-[background-color,color,box-shadow,opacity] duration-200 ease-[cubic-bezier(.2,.8,.2,1)]",
    "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
    "data-disabled:cursor-not-allowed [&_svg]:pointer-events-none",
  ],
  {
    variants: {
      variant: {
        /** Black filled main action (approved 2026-12-13). */
        primary:
          "rounded-lg bg-primary text-primary-foreground hover:bg-primary-hover data-disabled:bg-primary-disabled data-disabled:hover:bg-primary-disabled",
        /** White with a hairline border. */
        secondary:
          "rounded-lg bg-background text-foreground shadow-[inset_0_0_0_1px_var(--color-border)] hover:bg-muted data-disabled:text-faint data-disabled:hover:bg-background",
        /** Text only: "See all ›" and inline actions. */
        ghost:
          "rounded-lg text-foreground hover:bg-muted data-disabled:text-faint data-disabled:hover:bg-transparent",
        /** Red ghost for a destructive action ("Delete review"). */
        danger:
          "rounded-lg text-brand hover:bg-brand/8 data-disabled:text-faint data-disabled:hover:bg-transparent",
        /** Pill with a hairline and a chevron: `21 reviews ›`. */
        chip: "rounded-full bg-background text-foreground shadow-[inset_0_0_0_1px_var(--color-border)] hover:bg-muted data-disabled:text-faint",
        /** Variant and choice pickers. Selected = a 2px ink ring drawn as a
         * shadow, so the size never changes (PRD §12.4). */
        option:
          "rounded-lg bg-background text-foreground shadow-[inset_0_0_0_1px_var(--color-border)] hover:shadow-[inset_0_0_0_1px_var(--color-faint)] aria-pressed:shadow-[inset_0_0_0_2px_var(--color-foreground)] aria-checked:shadow-[inset_0_0_0_2px_var(--color-foreground)] data-disabled:text-faint data-disabled:line-through data-disabled:hover:shadow-[inset_0_0_0_1px_var(--color-border)]",
        /** Bare icon: 44px hit area, 36px rounded-square fill on hover and
         * focus (never round, PRD §14.1). */
        icon: "size-11 rounded-none text-foreground before:absolute before:inset-1 before:rounded-lg before:transition-colors before:duration-200 hover:before:bg-muted focus-visible:ring-0 focus-visible:ring-offset-0 focus-visible:before:ring-2 focus-visible:before:ring-ring data-disabled:text-faint data-disabled:hover:before:bg-transparent [&>svg]:relative",
      },
      size: {
        sm: "h-9 px-3 text-[13px]",
        md: "h-11 px-4 text-sm",
        /** Full-width form actions (PRD §12.9). */
        lg: "h-12 px-5 text-base font-semibold sm:text-[15px]",
      },
    },
    compoundVariants: [
      { variant: "chip", size: "sm", className: "h-8 ps-3 pe-2 text-[13px]" },
      { variant: "chip", size: "md", className: "h-9 ps-3.5 pe-2.5" },
      { variant: "icon", className: "h-11 px-0" },
    ],
    defaultVariants: { variant: "primary", size: "md" },
  },
);

type ButtonProps = ButtonPrimitive.Props &
  VariantProps<typeof buttonVariants> & {
    /** Waiting for the server: the spinner takes the `icon`'s place, or
     * the label's when there is none; the size stays. The handler still has
     * to ignore repeated presses. */
    loading?: boolean;
    /** The leading icon of a button that can be `loading`. */
    icon?: ReactNode;
  };

/**
 * A ripple from the press point (owner, 2026-12-15): a circle centred on
 * the pointer, big enough to reach the far corner. It grows and stays while
 * the pointer is held, then fades once it is released (`.btn-ripple` in
 * globals.css). Added to the DOM directly and removed when its fade ends,
 * so pressing never re-renders the button.
 */
function spawnRipple(layer: HTMLElement, event: PointerEvent<HTMLElement>) {
  if (event.button !== 0) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const box = layer.getBoundingClientRect();
  const x = event.clientX - box.left;
  const y = event.clientY - box.top;
  const r = Math.hypot(Math.max(x, box.width - x), Math.max(y, box.height - y));
  const dot = document.createElement("span");
  dot.className = "btn-ripple";
  dot.style.cssText = `left:${x - r}px;top:${y - r}px;width:${2 * r}px;height:${2 * r}px`;
  dot.addEventListener("animationend", (end) => {
    if (end.animationName === "ripple-fade") dot.remove();
  });
  const release = () => {
    dot.classList.add("is-out");
    window.removeEventListener("pointerup", release);
    window.removeEventListener("pointercancel", release);
  };
  window.addEventListener("pointerup", release);
  window.addEventListener("pointercancel", release);
  layer.append(dot);
}

/** Crossfade between an icon or label and the spinner. */
const SWAP =
  "transition-[opacity,scale] duration-300 ease-[cubic-bezier(.22,1,.36,1)] motion-reduce:transition-none";
const SWAP_OUT = "scale-50 opacity-0";

/**
 * One button for the whole app. `disabled` keeps it focusable and hoverable
 * (Base UI sets `aria-disabled` and swallows the click), so a `Tooltip` can
 * say why it is disabled (PRD §14.6).
 */
function Button({
  className,
  variant,
  size,
  focusableWhenDisabled = true,
  onPointerDown,
  loading,
  icon,
  children,
  ...props
}: ButtonProps) {
  const layer = useRef<HTMLSpanElement>(null);
  // Always mounted, so it fades out as smoothly as it fades in.
  const spinner = (
    <Spinner
      size={icon ? 16 : 20}
      idle={!loading}
      className={cn(SWAP, !loading && SWAP_OUT)}
    />
  );
  return (
    <ButtonPrimitive
      data-slot="button"
      focusableWhenDisabled={focusableWhenDisabled}
      aria-busy={loading || undefined}
      className={cn(
        buttonVariants({ variant, size, className }),
        icon && loading && "pointer-events-none opacity-70",
      )}
      // Base UI skips this on a disabled button, so those never ripple.
      onPointerDown={(event) => {
        onPointerDown?.(event);
        if (layer.current) spawnRipple(layer.current, event);
      }}
      {...props}
    >
      {/* First, so an icon button's (positioned) icon paints above it. */}
      <span
        ref={layer}
        aria-hidden
        className={cn(
          "pointer-events-none absolute overflow-hidden",
          variant === "icon"
            ? "inset-1 rounded-lg"
            : "inset-0 rounded-[inherit]",
        )}
      />
      {icon && (
        <span className="grid place-items-center *:[grid-area:1/1]">
          <span
            className={cn(
              SWAP,
              loading
                ? SWAP_OUT
                : // A brand logo keeps its colors, so it has to be greyed.
                  "group-data-disabled/button:opacity-40 group-data-disabled/button:grayscale",
            )}
          >
            {icon}
          </span>
          {spinner}
        </span>
      )}
      {loading === undefined || icon ? (
        children
      ) : (
        <>
          <span
            className={cn(
              "inline-flex items-center gap-2 transition-opacity duration-200",
              loading && "opacity-0",
            )}
          >
            {children}
          </span>
          <span className="absolute">{spinner}</span>
        </>
      )}
      {variant === "chip" && (
        <Icon
          icon={ArrowRight01Icon}
          size={16}
          flip
          className="text-faint transition-transform duration-300 group-hover/button:translate-x-0.5 rtl:group-hover/button:-translate-x-0.5"
        />
      )}
    </ButtonPrimitive>
  );
}

export { Button, buttonVariants };
