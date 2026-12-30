"use client";

import { ThumbsDownIcon, ThumbsUpIcon } from "@hugeicons/core-free-icons";
import {
  useState,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
} from "react";

import { cn } from "~/lib/utils";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { HeartIcon } from "~/ui/heart";

// The tone is a CSS var so the fill, glow and particles share it.
const KINDS = {
  save: { icon: HeartIcon, tone: "var(--color-brand)", tilt: "0deg" },
  like: { icon: ThumbsUpIcon, tone: "var(--color-like)", tilt: "-8deg" },
  dislike: { icon: ThumbsDownIcon, tone: "var(--color-link)", tilt: "8deg" },
};

/**
 * One burst's particles: a loose circle of the action's own icon, jittered
 * angles, distances, sizes, spins and timings. Seeded by the burst number,
 * so render stays pure and every burst looks different.
 */
export function particles(seed: number, count = 8) {
  let t = seed * 0x9e3779b9;
  const rand = () => {
    t = (t + 0x6d2b79f5) | 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 2 ** 32;
  };
  const between = (a: number, b: number) => a + (b - a) * rand();
  const turn = rand() * 360;
  return Array.from({ length: count }, (_, i) => {
    const angle =
      ((turn + (i * 360) / count + between(-14, 14)) * Math.PI) / 180;
    const distance = between(18, 28);
    return {
      x: Math.cos(angle) * distance,
      y: Math.sin(angle) * distance,
      size: between(5, 9),
      spin: between(-30, 30),
      duration: between(0.85, 1.1),
      delay: between(0, 0.05),
    };
  });
}

type ReactionButtonProps = ComponentProps<typeof Button> & {
  kind: keyof typeof KINDS;
  /** Saved / liked / disliked. */
  on: boolean;
  label: string;
  /** Beside the icon, e.g. a count. */
  children?: ReactNode;
};

/**
 * The animated icon of a reaction (PRD §4.6, §12.4). It only shows `on`: when
 * that turns true the fill eases in, the icon pops softly (thumbs tilt), a
 * faint glow blooms and small copies of the icon burst out (`.reaction-*` in
 * globals.css). Turning false shrinks the fill, in the tone, with no burst;
 * one already flying finishes. Mounting already on (a saved product) does not
 * animate. `ReactionButton` wraps it;
 * the story viewer puts it in its own round button.
 */
export function ReactionIcon({
  kind,
  on,
  size = 20,
}: {
  kind: keyof typeof KINDS;
  on: boolean;
  size?: number;
}) {
  const { icon, tone, tilt } = KINDS[kind];
  const [prev, setPrev] = useState(on);
  const [burst, setBurst] = useState(0);
  if (on !== prev) {
    setPrev(on);
    if (on) setBurst((n) => n + 1);
  }
  // A burst plays out even if a quick tap turns it off again: only the fill
  // shrinks, so fast taps never cut the animation short.
  const bursting = burst > 0;
  return (
    // New key per burst, so the pop and the particles replay.
    <span
      key={burst}
      data-on={on}
      data-burst={bursting}
      style={
        {
          "--tone": tone,
          "--tilt": tilt,
          width: size,
          height: size,
        } as CSSProperties
      }
      className="reaction relative grid place-items-center"
    >
      <Icon icon={icon} size={size} className="col-start-1 row-start-1" />
      {/* The heart's shine (its second path) turns white on its fill. */}
      <Icon
        icon={icon}
        size={size}
        className={cn(
          "reaction-fill col-start-1 row-start-1",
          kind === "save"
            ? "[&_path:first-child]:fill-current [&_path:nth-child(2)]:stroke-white"
            : "[&_path]:fill-current",
        )}
      />
      {bursting && (
        <span aria-hidden className="contents">
          <span className="reaction-glow" />
          {particles(burst).map((p, i) => (
            <span
              key={i}
              className="reaction-particle"
              style={
                {
                  "--x": `${p.x}px`,
                  "--y": `${p.y}px`,
                  "--s": `${p.size}px`,
                  "--r": `${p.spin}deg`,
                  "--d": `${p.duration}s`,
                  "--w": `${p.delay}s`,
                } as CSSProperties
              }
            >
              <Icon
                icon={icon}
                className={
                  kind === "save"
                    ? "[&_path:first-child]:fill-current [&_path:nth-child(2)]:hidden"
                    : "[&_path]:fill-current"
                }
              />
            </span>
          ))}
        </span>
      )}
    </span>
  );
}

/** Save heart, like and dislike as an icon button. */
export function ReactionButton({
  kind,
  on,
  label,
  children,
  ...props
}: ReactionButtonProps) {
  return (
    <Button variant="icon" aria-label={label} aria-pressed={on} {...props}>
      <ReactionIcon kind={kind} on={on} />
      {children}
    </Button>
  );
}
