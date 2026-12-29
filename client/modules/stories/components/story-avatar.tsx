import Image from "next/image";

import { LogoMark } from "~/components/logo";
import { cn } from "~/lib/utils";
import { storeInitials } from "~/modules/stores/store-initials";

/** A round avatar (PRD §4.26): the store's logo, Vendora's red mark, or grey
 * initials, never a random colour. People without a photo get initials. */
export function StoryAvatar({
  name,
  image,
  isPlatform = false,
  size,
  className,
}: {
  name: string;
  image: string | null;
  isPlatform?: boolean;
  size: number;
  className?: string;
}) {
  const box = cn(
    "grid shrink-0 place-items-center overflow-hidden rounded-full",
    className,
  );
  if (image) {
    return (
      <span className={box} style={{ width: size, height: size }}>
        <Image
          src={image}
          alt=""
          // Three times its size: sharp on 3x phone screens, and inside a
          // ring it is drawn bigger than `size` (owner, 2026-12-29).
          width={size * 3}
          height={size * 3}
          draggable={false}
          className="size-full object-cover"
        />
      </span>
    );
  }
  if (isPlatform) {
    return (
      <span
        className={cn(box, "bg-brand")}
        style={{ width: size, height: size }}
      >
        {/* Fills the box: inside a ring the box is smaller than `size`. */}
        <LogoMark size={size} className="size-full" />
      </span>
    );
  }
  return (
    <span
      aria-hidden
      className={cn(box, "font-display bg-muted text-ink-hover font-bold")}
      style={{ width: size, height: size, fontSize: size * 0.3 }}
    >
      {storeInitials(name)}
    </span>
  );
}

export type RingState = "new" | "seen" | "none" | "upload";

/** The story ring around an avatar: red while it has unseen stories, grey
 * when all are seen; `upload` fills red with the posting progress (0–1). */
export function StoryRing({
  state,
  size,
  progress = 0,
  children,
}: {
  state: RingState;
  /** The outer size. */
  size: number;
  progress?: number;
  children: React.ReactNode;
}) {
  return (
    <span
      data-state={state}
      className="story-ring"
      style={
        {
          width: size,
          height: size,
          "--p": `${Math.round(progress * 100)}%`,
        } as React.CSSProperties
      }
    >
      {children}
    </span>
  );
}
