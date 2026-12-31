"use client";

import { ArrowLeft01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons";
import useEmblaCarousel from "embla-carousel-react";
import { useReducedMotion } from "motion/react";
import { useLocale } from "next-intl";
import { useCallback, useSyncExternalStore, type ReactNode } from "react";

import { useHydrated } from "~/hooks/use-hydrated";
import { Link } from "~/i18n/navigation";
import { dirOf, type Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { afterSlideStarts } from "~/lib/page-slide";
import { cn } from "~/lib/utils";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";

type Options = NonNullable<Parameters<typeof useEmblaCarousel>[0]>;

/** Embla in the page's direction, with where it stands. `positions` is the
 * count until Embla has measured the slides. */
export function useSlider(positions: number, options?: Options) {
  const locale = useLocale() as Locale;
  const reduce = useReducedMotion();
  const [ref, api] = useEmblaCarousel({
    align: "start",
    duration: 20,
    direction: dirOf(locale),
    ...options,
  });

  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      // Autoplay changes it by itself, maybe as a page slide starts.
      const onChange = () => afterSlideStarts(onStoreChange);
      api?.on("select", onChange).on("reInit", onChange);
      return () => {
        api?.off("select", onChange).off("reInit", onChange);
      };
    },
    [api],
  );
  const at = useSyncExternalStore(
    subscribe,
    () => api?.selectedScrollSnap() ?? 0,
    () => 0,
  );
  const count = useSyncExternalStore(
    subscribe,
    // No snaps while Embla is off (phones scroll by themselves).
    () => api?.scrollSnapList().length || positions,
    () => positions,
  );
  const go = (n: number) => api?.scrollTo(n, reduce ?? false);
  return { ref, at, count, go };
}

/** One dot per position, the current one a pill. */
export function SliderDots({
  at,
  count,
  go,
  label,
  dotClassName,
}: {
  at: number;
  count: number;
  go: (n: number) => void;
  label: (n: number) => string;
  /** Sizes and colors; `data-current` marks the pill. */
  dotClassName: string;
}) {
  const hydrated = useHydrated();
  return Array.from({ length: count }, (_, i) => (
    <button
      key={i}
      type="button"
      aria-label={label(i + 1)}
      aria-current={i === at}
      disabled={!hydrated}
      onClick={() => go(i)}
      className="focus-visible:ring-ring group/dot relative grid place-items-center rounded-sm px-0.5 py-1.5 outline-none before:absolute before:inset-x-0 before:-inset-y-2 focus-visible:ring-2"
    >
      <span
        data-current={i === at || undefined}
        className={cn(
          "block rounded-full transition-[width,background-color] duration-300 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none",
          dotClassName,
        )}
      />
    </button>
  ));
}

const ARROW =
  "size-8 before:inset-0 [&>[data-ripple]]:inset-0 [&>svg]:size-[18px]";

/**
 * A home section (PRD §4.21): `[Title … ‹ • ━ • › | See all ›]` over a sliding
 * track; on phones the title and "See all" over a row to swipe. `slides` are
 * the track's `<li>`s, sized by the caller.
 */
export function SliderSection({
  title,
  seeAll,
  perView,
  slides,
  total,
  className,
  viewportClassName,
  trackClassName,
}: {
  title: string;
  /** Where "See all" goes. */
  seeAll: string;
  /** Slides visible at once on desktop. */
  perView: number;
  slides: ReactNode;
  total: number;
  className?: string;
  viewportClassName?: string;
  trackClassName?: string;
}) {
  const t = useT();
  const hydrated = useHydrated();
  const { ref, at, count, go } = useSlider(Math.max(1, total - perView + 1), {
    breakpoints: { "(max-width: 767.98px)": { active: false } },
  });
  return (
    <section
      aria-label={title}
      className={cn(
        "mx-auto flex w-full max-w-[1320px] flex-col gap-3 md:gap-4 md:px-6",
        className,
      )}
    >
      <div className="flex items-center gap-4 max-md:px-4">
        <h2 className="min-w-0 flex-1 truncate text-lg font-bold md:text-xl ltr:tracking-[-0.02em]">
          {title}
        </h2>
        {count > 1 && (
          <>
            <div className="flex items-center gap-1 max-md:hidden">
              <Button
                variant="icon"
                aria-label={t("home.previous")}
                disabled={!hydrated || at === 0}
                onClick={() => go(at - 1)}
                className={ARROW}
              >
                <Icon icon={ArrowLeft01Icon} size={18} flip />
              </Button>
              <SliderDots
                at={at}
                count={count}
                go={go}
                label={(n) => t("home.position", { title, n, total: count })}
                dotClassName="bg-foreground/18 data-current:bg-foreground size-1.5 data-current:w-[18px]"
              />
              <Button
                variant="icon"
                aria-label={t("home.next")}
                disabled={!hydrated || at === count - 1}
                onClick={() => go(at + 1)}
                className={ARROW}
              >
                <Icon icon={ArrowRight01Icon} size={18} flip />
              </Button>
            </div>
            <span
              aria-hidden
              className="bg-border h-[18px] w-px max-md:hidden"
            />
          </>
        )}
        <SeeAll href={seeAll} title={title} />
      </div>
      <div
        ref={ref}
        data-no-swipe
        className={cn(
          "max-md:snap-row relative select-none md:overflow-hidden",
          viewportClassName,
        )}
      >
        <ul className={cn("flex max-md:w-max max-md:px-4", trackClassName)}>
          {slides}
        </ul>
      </div>
    </section>
  );
}

/** "See all ›" at the end of a title row. */
export function SeeAll({
  href,
  title,
  children,
  className,
}: {
  href: string;
  /** What of, for screen readers. */
  title?: string;
  /** Another label. */
  children?: ReactNode;
  className?: string;
}) {
  const t = useT("categories");
  return (
    <Link
      href={href}
      className={cn(
        "group/all hover:text-link focus-visible:ring-ring relative flex shrink-0 items-center gap-0.5 rounded-sm text-[13px] font-semibold transition-colors duration-200 outline-none before:absolute before:-inset-x-2 before:-inset-y-3 focus-visible:ring-2",
        className,
      )}
    >
      {children ?? t("seeAll")}
      {title && <span className="sr-only">: {title}</span>}
      <Icon
        icon={ArrowRight01Icon}
        size={16}
        flip
        className="transition-transform duration-300 group-hover/all:translate-x-[3px] motion-reduce:transition-none rtl:group-hover/all:-translate-x-[3px]"
      />
    </Link>
  );
}
