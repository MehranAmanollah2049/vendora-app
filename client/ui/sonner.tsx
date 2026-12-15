"use client";

import {
  Alert02Icon,
  AlertCircleIcon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  InformationCircleIcon,
} from "@hugeicons/core-free-icons";
import { useEffect, type CSSProperties } from "react";
import { Toaster as Sonner, type ToasterProps } from "sonner";

import { cn } from "~/lib/utils";

import { Icon } from "./icon";

// Toasts (PRD §14.9, boards `Toasts` and `MobileToasts*`). Only the look is
// ours (`unstyled` + `classNames`); stacking, hover pause, swipe, keyboard
// and the live region are Sonner's. Stack greys and the Undo line are in
// globals.css.

/** Durations (§14.9). An Undo toast also gets `className: "toast-undo"`,
 * which draws the draining line. Loading stays until it resolves. */
export const TOAST_MS = { base: 4000, action: 6000, undo: 5000, error: 8000 };

const pop = "animate-[toast-icon-pop_.3s_cubic-bezier(.2,1.2,.4,1)]";

const icons: ToasterProps["icons"] = {
  success: (
    <Icon icon={CheckmarkCircle02Icon} className={cn("text-toast-ok", pop)} />
  ),
  error: (
    <Icon icon={AlertCircleIcon} className={cn("text-toast-error", pop)} />
  ),
  warning: (
    <Icon icon={Alert02Icon} className={cn("text-toast-warning", pop)} />
  ),
  info: (
    <Icon icon={InformationCircleIcon} className={cn("text-toast-info", pop)} />
  ),
  loading: (
    <span className="block size-4 animate-[toast-spin_.8s_linear_infinite] rounded-full border-2 border-white/20 border-t-white" />
  ),
  close: <Icon icon={Cancel01Icon} size={16} />,
};

/**
 * Collapses the spread stack. Sonner only collapses on `mouseleave`, and
 * skips that while a pointer is down, so a drag that ends outside the stack,
 * a tap elsewhere on a phone, or focus moving away would leave it spread.
 * Sonner's handler is React's `onMouseLeave`, which a `mouseout` towards
 * the page triggers.
 */
function collapse(list: HTMLElement) {
  list.dispatchEvent(
    new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.body }),
  );
}

function useCollapseOnLeave() {
  useEffect(() => {
    const list = () =>
      document.querySelector<HTMLElement>("[data-sonner-toaster]");
    const outside = (node: EventTarget | null) =>
      !(node instanceof Node) || !list()?.contains(node);

    // After a drag or press: Sonner has cleared its "interacting" flag by
    // the next frame; collapse unless the mouse is still over the stack.
    const onPointerUp = () =>
      requestAnimationFrame(() => {
        const el = list();
        if (el && !el.matches(":hover")) collapse(el);
      });
    // A tap or click anywhere else.
    const onPointerDown = (event: PointerEvent) => {
      const el = list();
      if (el && outside(event.target)) collapse(el);
    };
    // Keyboard focus leaving the toasts (Tab, or Alt+T then away).
    const onFocusOut = (event: FocusEvent) => {
      const el = list();
      if (el && !outside(event.target) && outside(event.relatedTarget))
        collapse(el);
    };

    document.addEventListener("pointerup", onPointerUp);
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("focusout", onFocusOut);
    return () => {
      document.removeEventListener("pointerup", onPointerUp);
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("focusout", onFocusOut);
    };
  }, []);
}

function Toaster({
  dir,
  closeLabel,
  ...props
}: ToasterProps & { dir: "ltr" | "rtl"; closeLabel: string }) {
  useCollapseOnLeave();
  return (
    <Sonner
      theme="light"
      dir={dir}
      position="bottom-center"
      visibleToasts={3}
      gap={10}
      offset={24}
      mobileOffset={{ bottom: "var(--toast-offset)", left: 16, right: 16 }}
      duration={TOAST_MS.base}
      closeButton
      // Drag down or sideways to dismiss (Sonner's default here is down only).
      swipeDirections={["bottom", "left", "right"]}
      icons={icons}
      style={{ "--width": "400px" } as CSSProperties}
      toastOptions={{
        unstyled: true,
        closeButtonAriaLabel: closeLabel,
        classNames: {
          // Icon, text, action and × share one vertical center, 12px gaps;
          // 16px padding, 10px before the × (none on phones: no ×). Never
          // `overflow-hidden`: it clips Sonner's ::after that bridges the
          // gaps of a spread stack, and hovering a gap then collapses and
          // re-spreads it (blinks). `select-none`: a drag that selects text
          // cancels the swipe.
          toast:
            "font-sans flex w-(--width) max-sm:w-full min-h-13 cursor-grab items-center gap-3 rounded-[14px] select-none active:cursor-grabbing bg-foreground py-3.5 ps-4 pe-2.5 text-white shadow-toast max-sm:pe-4 max-sm:has-data-button:pe-3",
          icon: "relative flex size-5 shrink-0 items-center justify-center",
          content: "flex min-w-0 flex-1 flex-col gap-0.5",
          title: "text-sm leading-5 font-semibold",
          description: "text-[13px] leading-[18px] text-primary-disabled",
          actionButton:
            "inline-flex h-8 shrink-0 cursor-pointer items-center rounded-lg bg-white px-3 text-[13px] leading-none font-semibold text-foreground transition-[background-color,scale] duration-200 hover:bg-toast-action-hover active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white",
          // Sonner renders × first; `order-last` puts it at the end.
          closeButton:
            "order-last grid size-7 shrink-0 cursor-pointer place-items-center rounded-lg text-faint transition-colors duration-200 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white max-sm:hidden",
        },
      }}
      {...props}
    />
  );
}

export { Toaster };
