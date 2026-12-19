"use client";

import { Dialog } from "@base-ui/react/dialog";
import { Search01Icon } from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import { useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { flushSync } from "react-dom";

import { dirOf, type Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { useTrending } from "~/modules/search/queries";
import { Button } from "~/ui/button";
import { DialogOverlay, DialogPortal } from "~/ui/dialog";
import { Icon } from "~/ui/icon";

import { ClearButton } from "./clear-button";
import { SearchPanel } from "./search-panel";

/** Around the field: the panel's padding, and its distance to the window. */
const PAD = 12;
const WIDTH = 608;

/** Where the panel is, and the field it grows from (`search-morph`). */
function placeOf(from: DOMRect, full: boolean, rtl: boolean): CSSProperties {
  const page = document.documentElement.clientWidth;
  if (full) {
    const top = `${PAD}px + env(safe-area-inset-top)`;
    return {
      "--lift": `calc(${from.top}px - (${top}))`,
      "--t": `calc(${top})`,
      "--r": `${page - from.right}px`,
      "--b": `calc(100% - ${from.height + PAD}px - env(safe-area-inset-top))`,
      "--l": `${from.left}px`,
      "--shut": "10px",
      "--round": "0px",
    } as CSSProperties;
  }
  const start = Math.max(PAD, (rtl ? page - from.right : from.left) - PAD);
  const width = Math.min(WIDTH, page - start - PAD);
  const top = Math.max(PAD, from.top - PAD);
  const rest = `${width - from.width - PAD}px`;
  return {
    top,
    insetInlineStart: start,
    width,
    "--lift": `${from.top - PAD - top}px`,
    "--t": `${PAD}px`,
    "--b": `calc(100% - ${from.height + PAD}px)`,
    "--r": rtl ? `${PAD}px` : rest,
    "--l": rtl ? rest : `${PAD}px`,
    "--shut": "21px",
    "--round": "28px",
  } as CSSProperties;
}

/**
 * Search (PRD §4.18): a field, or an icon in a phone bar, that grows into the
 * panel (boards `HeaderSearch`) or into a full screen (`MobileHomeSearch`).
 */
export function SearchBox({
  as,
  full = false,
  className,
}: {
  as: "field" | "icon";
  /** Phones: the whole screen. */
  full?: boolean;
  className?: string;
}) {
  const t = useT("shell");
  const rtl = dirOf(useLocale() as Locale) === "rtl";
  const [open, setOpen] = useState(false);
  // Stays in the field when the panel closes.
  const [text, setText] = useState("");
  const [place, setPlace] = useState<CSSProperties>();
  const input = useRef<HTMLInputElement>(null);
  // Loaded with the field, so it opens straight into them.
  useTrending();

  const show = (event: MouseEvent<HTMLElement>) => {
    setPlace(placeOf(event.currentTarget.getBoundingClientRect(), full, rtl));
    // Phones bring up the keyboard only for a focus inside the tap itself.
    flushSync(() => setOpen(true));
    input.current?.focus();
    // A mouse has no × for the text: typing replaces it.
    if (!full) input.current?.select();
  };

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      {as === "icon" ? (
        <Button
          variant="icon"
          aria-label={t("search")}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={show}
          className={className}
        >
          <Icon icon={Search01Icon} />
        </Button>
      ) : (
        <div
          className={cn(
            "bg-muted text-muted-foreground relative flex items-center",
            className,
          )}
        >
          <Icon icon={Search01Icon} size={18} className="text-faint" />
          <span
            className={cn(
              "min-w-0 flex-1 truncate",
              text && ["text-foreground", full && "pe-7 text-base"],
            )}
          >
            {text || t("searchHint")}
          </span>
          <button
            type="button"
            aria-label={t("search")}
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={show}
            className="focus-visible:ring-ring absolute inset-0 cursor-text! rounded-[inherit] outline-none focus-visible:ring-2"
          />
          {full && (
            <ClearButton
              shown={text !== ""}
              onClick={() => setText("")}
              className="absolute end-1"
            />
          )}
        </div>
      )}
      <DialogPortal>
        {!full && (
          <DialogOverlay className="bg-foreground/45 duration-400 data-ending-style:duration-300" />
        )}
        <Dialog.Popup
          initialFocus={input}
          style={place}
          className={cn(
            "search-morph fixed z-50 flex flex-col outline-none",
            full ? "inset-0" : "max-h-[calc(100dvh-24px)]",
          )}
        >
          <Dialog.Title className="sr-only">{t("search")}</Dialog.Title>
          <SearchPanel
            full={full}
            input={input}
            text={text}
            setText={setText}
            onClose={() => setOpen(false)}
          />
        </Dialog.Popup>
      </DialogPortal>
    </Dialog.Root>
  );
}
