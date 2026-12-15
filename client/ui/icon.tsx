import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";

import { cn } from "~/lib/utils";

export type { IconSvgElement };

/**
 * The one way to draw an icon (PRD §14.1): Hugeicons free "stroke rounded"
 * at stroke 1.75. `flip` mirrors directional icons (arrows, chevrons) in
 * RTL. Decorative unless `label` is given.
 */
export function Icon({
  icon,
  size = 20,
  flip = false,
  label,
  className,
}: {
  icon: IconSvgElement;
  /** 20 in headers and buttons, 16 inline with text, 22 in the tab bar. */
  size?: number;
  flip?: boolean;
  label?: string;
  className?: string;
}) {
  return (
    <HugeiconsIcon
      icon={icon}
      size={size}
      strokeWidth={1.75}
      className={cn("shrink-0", flip && "rtl:-scale-x-100", className)}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? "img" : undefined}
    />
  );
}
