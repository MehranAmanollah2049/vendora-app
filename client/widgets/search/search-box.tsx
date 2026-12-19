"use client";

import { Dialog } from "@base-ui/react/dialog";
import { Search01Icon } from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import { useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { flushSync } from "react-dom";

import { useHydrated } from "~/hooks/use-hydrated";
import { dirOf, type Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { useTrending } from "~/modules/search/queries";
import { Button } from "~/ui/button";
import { DialogOverlay, DialogPortal } from "~/ui/dialog";
import { Icon } from "~/ui/icon";

import { SearchPanel } from "./search-panel";

/** Around the field: the panel's padding. */
const PAD = 8;
const WIDTH = 600;

/** Where the panel is, and the field it grows from (`search-morph`). */
function placeOf(from: DOMRect, full: boolean, rtl: boolean): CSSProperties {
  const page = document.documentElement.clientWidth;
  if (full) {
    return {
      "--t": `${from.top}px`,
      "--r": `${page - from.right}px`,
      "--b": `calc(100% - ${from.bottom}px)`,
      "--l": `${from.left}px`,
      "--round": "10px",
      "--round-open": "0px",
    } as CSSProperties;
  }
  const start = Math.max(0, (rtl ? page - from.right : from.left) - PAD);
  const width = Math.min(WIDTH, page - start - 2 * PAD);
  const rest = `${width - from.width - 2 * PAD}px`;
  return {
    top: from.top - PAD,
    insetInlineStart: start,
    width,
    "--t": "0px",
    "--r": rtl ? "0px" : rest,
    "--b": `calc(100% - ${from.height + 2 * PAD}px)`,
    "--l": rtl ? rest : "0px",
    "--round": "29px",
    "--round-open": "24px",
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
  const hydrated = useHydrated();
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<CSSProperties>();
  const input = useRef<HTMLInputElement>(null);
  // Loaded with the field, so it opens straight into them.
  useTrending();

  const show = (event: MouseEvent<HTMLElement>) => {
    setPlace(placeOf(event.currentTarget.getBoundingClientRect(), full, rtl));
    // Phones bring up the keyboard only for a focus inside the tap itself.
    flushSync(() => setOpen(true));
    input.current?.focus();
  };

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      {as === "icon" ? (
        <Button
          variant="icon"
          aria-label={t("search")}
          aria-haspopup="dialog"
          aria-expanded={open}
          disabled={!hydrated}
          onClick={show}
          className={className}
        >
          <Icon icon={Search01Icon} />
        </Button>
      ) : (
        <button
          type="button"
          aria-label={t("search")}
          aria-haspopup="dialog"
          aria-expanded={open}
          disabled={!hydrated}
          onClick={show}
          className={cn(
            "bg-muted text-muted-foreground focus-visible:ring-ring flex cursor-text! items-center text-start transition-opacity duration-200 outline-none focus-visible:ring-2 disabled:cursor-not-allowed! disabled:opacity-50",
            className,
          )}
        >
          <Icon icon={Search01Icon} size={18} className="text-faint" />
          <span className="min-w-0 flex-1 truncate">{t("searchHint")}</span>
        </button>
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
            full
              ? "inset-0"
              : "max-h-[calc(100dvh-24px)] drop-shadow-[0_24px_30px_rgb(15_16_18/.18)]",
          )}
        >
          <Dialog.Title className="sr-only">{t("search")}</Dialog.Title>
          <div
            className={cn(
              "search-clip bg-background flex min-h-0 flex-1 flex-col",
              full ? "pt-[env(safe-area-inset-top)]" : "p-2",
            )}
          >
            <SearchPanel
              full={full}
              input={input}
              onClose={() => setOpen(false)}
            />
          </div>
        </Dialog.Popup>
      </DialogPortal>
    </Dialog.Root>
  );
}
