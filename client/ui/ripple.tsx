"use client";

import { cn } from "~/lib/utils";

/**
 * A ripple from the press point (owner, 2026-12-15): a circle centred on
 * the pointer, big enough to reach the far corner. It grows and stays while
 * the pointer is held, then fades once it is released (`.btn-ripple` in
 * globals.css). Added to the DOM directly and removed when its fade ends,
 * so pressing never re-renders anything.
 */
function spawnRipple(layer: HTMLElement, event: PointerEvent) {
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

function attach(layer: HTMLSpanElement) {
  const host = layer.parentElement!;
  const press = (event: PointerEvent) => {
    if (!host.matches(":disabled, [data-disabled]")) spawnRipple(layer, event);
  };
  host.addEventListener("pointerdown", press);
  return () => host.removeEventListener("pointerdown", press);
}

/** Makes its parent ripple when pressed. `Button` has one; any other button,
 * or a link that looks like one, holds it as its first child and is
 * `relative` (PRD §14.1). */
export function Ripple({ className }: { className?: string }) {
  return (
    <span
      ref={attach}
      data-ripple
      aria-hidden
      className={cn(
        "pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]",
        className,
      )}
    />
  );
}
