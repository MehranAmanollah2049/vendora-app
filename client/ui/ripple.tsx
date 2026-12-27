"use client";

import { cn } from "~/lib/utils";

/**
 * A ripple from the press point (owner, 2026-12-15): a circle centred on
 * the pointer, big enough to reach the far corner. It grows and stays while
 * the pointer is held, then fades once it is released (`.btn-ripple` in
 * globals.css). Added to the DOM directly and removed when its fade ends,
 * so pressing never re-renders anything.
 */
/** The layer's corners as a `clip-path`. Safari lets a growing (transformed)
 * ripple spill past `overflow: hidden` + `border-radius`, and an inherited
 * radius is the host's outer curve while the layer sits inside its border:
 * the clip follows the inner curve, in every browser (owner, 2026-12-27). */
function cornersOf(layer: HTMLElement) {
  const own = getComputedStyle(layer);
  const host = getComputedStyle(layer.parentElement!);
  const sides = [
    ["TopLeft", "Top", "Left"],
    ["TopRight", "Top", "Right"],
    ["BottomRight", "Bottom", "Right"],
    ["BottomLeft", "Bottom", "Left"],
  ] as const;
  const radii = sides.map(([corner, a, b]) => {
    const value = own.getPropertyValue(`border-${kebab(corner)}-radius`);
    // Percentages scale with the box; only an inherited px radius shrinks.
    if (value.endsWith("%") || value !== host[`border${corner}Radius`]) {
      return value;
    }
    const border = Math.max(
      parseFloat(host[`border${a}Width`]),
      parseFloat(host[`border${b}Width`]),
    );
    return `${Math.max(0, parseFloat(value) - border)}px`;
  });
  return `inset(0 round ${radii.join(" ")})`;
}
const kebab = (s: string) =>
  s.replace(/[A-Z]/g, (c, i) => (i ? "-" : "") + c.toLowerCase());

function spawnRipple(layer: HTMLElement, event: PointerEvent) {
  if (event.button !== 0) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  layer.style.clipPath = cornersOf(layer);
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
