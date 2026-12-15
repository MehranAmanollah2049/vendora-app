"use client";

import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

import { cn } from "~/lib/utils";

/** Mounted once in the root layout: tooltips appear after ~120ms (§14.6). */
function TooltipProvider({
  delay = 120,
  ...props
}: TooltipPrimitive.Provider.Props) {
  return (
    <TooltipPrimitive.Provider
      data-slot="tooltip-provider"
      delay={delay}
      {...props}
    />
  );
}

/** How long a tap keeps a disabled option's tooltip open on touch (§14.6). */
const TAP_MS = 2000;

const TapContext = createContext<(() => void) | null>(null);

/**
 * Base UI tooltips don't open on touch. Here a tap on a disabled trigger
 * (or a row holding a disabled control) opens the tooltip for ~2s, so
 * phones also learn why an option is off (§14.6).
 */
function Tooltip({
  open: openProp,
  onOpenChange,
  ...props
}: TooltipPrimitive.Root.Props) {
  const [open, setOpen] = useState(false);
  const tapTimer = useRef<number | null>(null);

  const stopTap = useCallback(() => {
    if (tapTimer.current !== null) window.clearTimeout(tapTimer.current);
    tapTimer.current = null;
  }, []);
  useEffect(() => stopTap, [stopTap]);

  const showOnTap = useCallback(() => {
    stopTap();
    setOpen(true);
    tapTimer.current = window.setTimeout(() => {
      tapTimer.current = null;
      setOpen(false);
    }, TAP_MS);
  }, [stopTap]);

  return (
    <TapContext.Provider value={showOnTap}>
      <TooltipPrimitive.Root
        data-slot="tooltip"
        open={openProp ?? open}
        onOpenChange={(next, details) => {
          // The tap's own press would close it at once; the timer decides.
          if (!next && tapTimer.current !== null) return;
          setOpen(next);
          onOpenChange?.(next, details);
        }}
        {...props}
      />
    </TapContext.Provider>
  );
}

const DISABLED =
  '[aria-disabled="true"], :has([disabled], [aria-disabled="true"])';

function TooltipTrigger({
  onPointerDownCapture,
  ...props
}: TooltipPrimitive.Trigger.Props) {
  const showOnTap = useContext(TapContext);
  return (
    <TooltipPrimitive.Trigger
      data-slot="tooltip-trigger"
      // Capture phase: Base UI drops onPointerDown on disabled buttons.
      onPointerDownCapture={(event) => {
        onPointerDownCapture?.(event);
        if (
          event.pointerType === "touch" &&
          event.currentTarget.matches(DISABLED)
        )
          showOnTap?.();
      }}
      {...props}
    />
  );
}

/** Ink bubble, white 12px/500 text, 6px radius, small arrow, max 220px;
 * fades in with a 4px slide, in a portal so nothing clips it (§14.6). */
function TooltipContent({
  className,
  side = "top",
  sideOffset = 8,
  align = "center",
  alignOffset = 0,
  children,
  ...props
}: TooltipPrimitive.Popup.Props &
  Pick<
    TooltipPrimitive.Positioner.Props,
    "align" | "alignOffset" | "side" | "sideOffset"
  >) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Positioner
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        collisionPadding={8}
        className="isolate z-50"
      >
        <TooltipPrimitive.Popup
          data-slot="tooltip-content"
          className={cn(
            "bg-foreground text-background z-50 w-fit max-w-[220px] origin-(--transform-origin) rounded-sm px-2.5 py-1.5 text-xs leading-4 font-medium",
            "transition-[opacity,translate] duration-150 ease-out data-ending-style:opacity-0 data-starting-style:opacity-0",
            "data-[side=bottom]:data-starting-style:-translate-y-1 data-[side=left]:data-starting-style:translate-x-1 data-[side=right]:data-starting-style:-translate-x-1 data-[side=top]:data-starting-style:translate-y-1",
            "motion-reduce:translate-none",
            className,
          )}
          {...props}
        >
          {children}
          <TooltipPrimitive.Arrow className="bg-foreground size-2 rotate-45 rounded-[1px] data-[side=bottom]:-top-1 data-[side=left]:-right-1 data-[side=right]:-left-1 data-[side=top]:-bottom-1" />
        </TooltipPrimitive.Popup>
      </TooltipPrimitive.Positioner>
    </TooltipPrimitive.Portal>
  );
}

export { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger };
