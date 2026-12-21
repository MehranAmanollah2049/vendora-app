"use client";

import { ArrowDown01Icon } from "@hugeicons/core-free-icons";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";

import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { Icon } from "~/ui/icon";

import { LINK } from "./parts";

/** Phones: shows the first `height` pixels of something long, with a fade,
 * and a button that opens the rest. Desktops show all of it. */
export function Clamp({
  height,
  more,
  children,
  layout,
}: {
  height: number;
  /** "See all". */
  more: string;
  children: ReactNode;
  /** Puts the content and its button in their places. */
  layout: (content: ReactNode, button: ReactNode) => ReactNode;
}) {
  const t = useT("product");
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState<number>();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!box.current) return;
    const observer = new ResizeObserver(([entry]) =>
      setFull(Math.ceil(entry!.contentRect.height)),
    );
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  // A few pixels over is a rounded line height, not another line.
  const short = full !== undefined && full <= height + 8;
  const shown = open || short ? full : height;
  const style = { "--shown": `${shown}px` } as CSSProperties;
  return layout(
    <div
      id={id}
      style={style}
      className={cn(
        "after:from-background relative overflow-hidden transition-[max-height] duration-400 ease-[cubic-bezier(.2,.8,.2,1)] after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:h-1/3 after:bg-linear-to-t after:to-transparent after:transition-opacity after:duration-300 motion-reduce:transition-none motion-reduce:after:transition-none max-md:max-h-(--shown) md:after:hidden",
        (open || short) && "after:opacity-0",
      )}
    >
      <div ref={box}>{children}</div>
    </div>,
    full !== undefined && !short && (
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className={cn(
          LINK,
          "relative self-start before:absolute before:-inset-x-2 before:-inset-y-3 md:hidden",
        )}
      >
        {open ? t("showLess") : more}
        <Icon
          icon={ArrowDown01Icon}
          size={14}
          className={cn(
            "transition-transform duration-300 motion-reduce:transition-none",
            open && "rotate-180",
          )}
        />
      </button>
    ),
  );
}
