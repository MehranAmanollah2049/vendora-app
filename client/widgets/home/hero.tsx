"use client";

import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import Image from "next/image";

import { SliderDots, useSlider } from "~/components/slider";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import type { Banner } from "~/modules/home/types";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";

/** The hero carousel (boards `Main` and `MobileHome`): one black slide per
 * banner, swiped or picked with the dots. */
export function Hero({ banners }: { banners: Banner[] }) {
  const t = useT("home");
  const { ref, at, count, go } = useSlider(banners.length);
  return (
    <section
      aria-label={t("hero")}
      aria-roledescription="carousel"
      className="relative flex min-w-0 flex-col"
    >
      <div
        ref={ref}
        className="bg-primary text-primary-foreground flex-1 overflow-hidden rounded-2xl select-none"
      >
        <ul className="flex h-full">
          {banners.map(({ id, title, image, link }, i) => (
            <li
              key={id}
              aria-label={t("slide", { n: i + 1, total: banners.length })}
              className="relative flex shrink-0 grow-0 basis-full items-center justify-between gap-3 p-5 md:min-h-[340px] md:gap-8 md:p-8 lg:p-12"
            >
              <div className="flex min-w-0 flex-1 flex-col items-start gap-2.5 md:gap-6">
                <h2 className="text-xl leading-[1.2] font-bold text-balance md:text-[32px] md:leading-[1.08] lg:text-[40px] ltr:tracking-[-0.02em] md:ltr:tracking-[-0.04em] rtl:leading-[1.35]">
                  {title}
                </h2>
                <Link
                  href={link}
                  className="md:bg-brand md:hover:bg-link focus-visible:ring-background relative flex items-center gap-0.5 rounded-lg text-[13px] font-semibold transition-colors duration-200 outline-none focus-visible:ring-2 max-md:before:absolute max-md:before:-inset-3 md:h-11 md:px-5 md:text-sm"
                >
                  <Ripple className="max-md:hidden" />
                  {t("shopNow")}
                  <span className="sr-only">: {title}</span>
                  <Icon
                    icon={ArrowRight01Icon}
                    size={16}
                    flip
                    className="md:hidden"
                  />
                </Link>
              </div>
              <span className="relative size-28 shrink-0 md:size-44 lg:size-60">
                <Image
                  src={image}
                  alt=""
                  fill
                  sizes="(max-width: 767px) 112px, 240px"
                  loading={i === 0 ? "eager" : "lazy"}
                  draggable={false}
                  className="object-contain"
                />
              </span>
            </li>
          ))}
        </ul>
      </div>
      {count > 1 && (
        <div className="flex justify-center max-md:mt-1.5 md:absolute md:start-7.5 md:bottom-6 lg:start-11.5">
          <SliderDots
            at={at}
            count={count}
            go={go}
            label={(n) => t("slide", { n, total: count })}
            dotClassName="size-[5px] bg-foreground/18 data-current:bg-foreground data-current:w-[18px] md:h-1 md:w-2 md:bg-white/30 md:data-current:bg-white md:data-current:w-[22px]"
          />
        </div>
      )}
    </section>
  );
}
