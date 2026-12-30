"use client";

import Image from "next/image";
import { useLocale } from "next-intl";
import { type ReactNode, useEffect } from "react";

import { SliderDots, useSlider } from "~/components/slider";
import { useHydrated } from "~/hooks/use-hydrated";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatNumber } from "~/lib/numbers";
import { cn } from "~/lib/utils";
import { Ripple } from "~/ui/ripple";

/** The photos (PRD §12.4): on phones edge to edge with dots, on desktop in a
 * square with the action rail and a draggable row of thumbnails. */
export function Gallery({
  images,
  title,
  slider: { ref, at, go },
  deal,
  rail,
}: {
  images: string[];
  title: string;
  /** The page's own: picking a variant can change the photo. */
  slider: ReturnType<typeof useSlider>;
  /** The "Flash deal" badge is on. */
  deal: boolean;
  rail: ReactNode;
}) {
  const t = useT("product");
  const locale = useLocale() as Locale;
  const hydrated = useHydrated();
  const total = images.length;
  const photo = (n: number) => t("photo", { n, total });
  // Draggable, and follows the photo when a swipe or a color pick moves it.
  const { ref: thumbsRef, go: thumbsGo } = useSlider(total, {
    dragFree: true,
    containScroll: "trimSnaps",
  });
  useEffect(() => thumbsGo(at), [at]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section
      aria-label={t("photos")}
      aria-roledescription="carousel"
      className="flex flex-col md:gap-3"
    >
      <div className="relative">
        <div ref={ref} data-no-swipe className="overflow-hidden select-none">
          <ul className="flex">
            {images.map((src, i) => (
              <li
                key={src}
                aria-label={photo(i + 1)}
                className="relative aspect-4/3 min-w-0 shrink-0 grow-0 basis-full md:aspect-square"
              >
                <Image
                  src={src}
                  alt={title}
                  fill
                  sizes="(max-width: 767px) 100vw, 360px"
                  loading={i === 0 ? "eager" : "lazy"}
                  draggable={false}
                  className="object-contain p-4 md:px-12 md:py-10"
                />
              </li>
            ))}
          </ul>
        </div>
        <div className="absolute start-0 top-0 flex flex-col max-md:hidden">
          {rail}
        </div>
        <span
          aria-hidden={!deal}
          className={cn(
            "bg-brand text-brand-foreground pill-center absolute end-0 top-1.5 h-6 rounded-full px-2.5 text-xs font-semibold transition-[scale,visibility] duration-200 motion-reduce:transition-none max-md:hidden",
            !deal && "invisible scale-0",
          )}
        >
          {t("flashDeal")}
        </span>
        {total > 1 && (
          <span
            aria-hidden
            dir="ltr"
            className="border-border bg-background text-muted-foreground pill-center absolute end-0 bottom-0 h-6 rounded-full border px-2.5 text-xs tabular-nums max-md:hidden"
          >
            {formatNumber(at + 1, locale)} / {formatNumber(total, locale)}
          </span>
        )}
      </div>
      {total > 1 && (
        <>
          <div className="flex justify-center pt-0.5 md:hidden">
            <SliderDots
              at={at}
              count={total}
              go={go}
              label={photo}
              dotClassName="bg-foreground/18 data-current:bg-foreground size-1.5 data-current:w-[18px]"
            />
          </div>
          <div
            ref={thumbsRef}
            data-no-swipe
            className="-m-1 overflow-hidden p-1 select-none max-md:hidden"
          >
            <ul className="flex gap-2">
              {images.map((src, i) => (
                <li key={src} className="shrink-0">
                  <button
                    type="button"
                    disabled={!hydrated}
                    aria-label={photo(i + 1)}
                    aria-current={i === at}
                    onClick={() => go(i)}
                    className="border-badge-border hover:border-faint aria-[current=true]:border-brand focus-visible:ring-ring relative block size-14 overflow-hidden rounded-lg border transition-[border-color,box-shadow] duration-200 outline-none focus-visible:ring-2 focus-visible:ring-offset-2 aria-[current=true]:shadow-[inset_0_0_0_1px_var(--color-brand)]"
                  >
                    <Ripple />
                    <Image
                      src={src}
                      alt=""
                      fill
                      sizes="56px"
                      draggable={false}
                      className="object-contain p-1.5"
                    />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </section>
  );
}
