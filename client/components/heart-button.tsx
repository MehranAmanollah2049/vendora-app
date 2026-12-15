"use client";

import { FavouriteIcon } from "@hugeicons/core-free-icons";
import { useState, type ComponentProps, type CSSProperties } from "react";

import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";

type HeartButtonProps = Omit<ComponentProps<typeof Button>, "variant"> & {
  saved: boolean;
  label: string;
};

/**
 * The save heart (PRD §4.6). It only shows `saved`: when that turns true
 * the fill grows in, the icon pops and 6 particles burst (`.heart-*` in
 * globals.css); turning false shrinks the fill with no burst. The page is
 * loaded saved without any animation.
 */
export function HeartButton({
  saved,
  label,
  className,
  ...props
}: HeartButtonProps) {
  const [prev, setPrev] = useState(saved);
  const [burst, setBurst] = useState(0);
  if (saved !== prev) {
    setPrev(saved);
    if (saved) setBurst((n) => n + 1);
  }

  return (
    <Button
      variant="icon"
      aria-label={label}
      aria-pressed={saved}
      className={className}
      {...props}
    >
      {/* New key per save, so the pop and the burst replay. */}
      <span
        key={burst}
        data-saved={saved}
        data-burst={burst > 0 && saved}
        className="heart relative grid size-5 place-items-center"
      >
        <Icon icon={FavouriteIcon} className="col-start-1 row-start-1" />
        <Icon
          icon={FavouriteIcon}
          className="heart-fill col-start-1 row-start-1 [&_path]:fill-current"
        />
        {burst > 0 && saved && (
          <span aria-hidden className="heart-burst">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <i key={i} style={{ "--i": i } as CSSProperties} />
            ))}
          </span>
        )}
      </span>
    </Button>
  );
}
