"use client";

import { ArrowLeft01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import { useEffect, useRef } from "react";

import { useT } from "~/i18n/use-t";
import type { Locale } from "~/i18n/routing";
import { formatNumber } from "~/lib/numbers";
import { cn } from "~/lib/utils";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Spinner } from "~/ui/spinner";

const STEP =
  "focus-visible:ring-ring relative inline-flex h-[34px] min-w-[34px] items-center justify-center overflow-hidden rounded-lg px-2.5 text-[13px] font-medium transition-colors duration-200 outline-none focus-visible:ring-2";

/** The pages to offer: the first, the last and those next to `page`, with
 * `null` for a gap. */
export function pagesAround(page: number, pages: number): (number | null)[] {
  const near = [...new Set([1, page - 1, page, page + 1, pages])]
    .filter((n) => n >= 1 && n <= pages)
    .sort((a, b) => a - b);
  return near.flatMap((n, i) =>
    i > 0 && n - near[i - 1]! > 1 ? [null, n] : [n],
  );
}

/**
 * Under a desktop panel list (PRD §14.6): "Showing 1–20 of 37" and the page
 * buttons. Hidden on phones, which load more on scroll, and when it all fits
 * on one page.
 */
export function PanelPager({
  page,
  limit,
  total,
  onPage,
}: {
  page: number;
  limit: number;
  total: number;
  onPage: (page: number) => void;
}) {
  const t = useT("panel");
  const locale = useLocale() as Locale;
  const pages = Math.ceil(total / limit);
  if (pages <= 1) return null;
  const n = (value: number) => formatNumber(value, locale);
  const arrow = (to: number, label: string, icon: typeof ArrowLeft01Icon) => {
    const off = to < 1 || to > pages;
    return (
      <button
        type="button"
        aria-label={label}
        disabled={off}
        onClick={() => onPage(to)}
        className={cn(
          STEP,
          "border-border bg-background enabled:hover:bg-muted disabled:text-faint border px-0",
        )}
      >
        {!off && <Ripple />}
        <Icon icon={icon} size={16} flip />
      </button>
    );
  };
  return (
    <nav
      aria-label={t("pages")}
      className="border-border text-muted-foreground flex items-center justify-between gap-4 border-t px-5 py-3.5 text-[13px] max-md:hidden"
    >
      <span>
        {t.rich("showing", {
          from: n((page - 1) * limit + 1),
          to: n(Math.min(page * limit, total)),
          total: n(total),
          b: (chunks) => (
            <b className="text-foreground font-semibold">{chunks}</b>
          ),
        })}
      </span>
      <span className="flex items-center gap-1">
        {arrow(page - 1, t("prev"), ArrowLeft01Icon)}
        <span className="mx-1 flex items-center gap-1">
          {pagesAround(page, pages).map((p, i) =>
            p === null ? (
              <span key={`gap${i}`} aria-hidden className="text-faint px-1">
                …
              </span>
            ) : (
              <button
                key={p}
                type="button"
                aria-current={p === page ? "page" : undefined}
                onClick={() => p !== page && onPage(p)}
                className={cn(
                  STEP,
                  p === page
                    ? "bg-muted text-foreground font-bold"
                    : "text-badge-text hover:bg-muted/60",
                )}
              >
                {p !== page && <Ripple />}
                {n(p)}
              </button>
            ),
          )}
        </span>
        {arrow(page + 1, t("next"), ArrowRight01Icon)}
      </span>
    </nav>
  );
}

/**
 * Under a phone panel list (PRD §14.6): loads the next page before the end
 * is reached, with a "Loading more…" row while there is more.
 */
export function LoadingMore({
  more,
  busy,
  onMore,
}: {
  more: boolean;
  /** A page is on its way. */
  busy: boolean;
  onMore: () => void;
}) {
  const t = useT("panel");
  const end = useRef<HTMLDivElement>(null);
  const ready = more && !busy;
  useEffect(() => {
    if (!ready || !end.current) return;
    // Starts over after each page, so a tall screen keeps filling up.
    const observer = new IntersectionObserver(
      ([entry]) => entry!.isIntersecting && onMore(),
      { rootMargin: "0px 0px 600px 0px" },
    );
    observer.observe(end.current);
    return () => observer.disconnect();
  }, [ready, onMore]);
  if (!more) return null;
  return (
    <div
      ref={end}
      role="status"
      className="text-muted-foreground flex items-center justify-center gap-2.5 p-4 text-[13px] md:hidden"
    >
      <Spinner size={16} />
      {t("loadingMore")}
    </div>
  );
}
