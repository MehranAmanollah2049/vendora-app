"use client";

import {
  ArrowRight01Icon,
  FavouriteIcon,
  Location01Icon,
  StarIcon,
} from "@hugeicons/core-free-icons";
import Image from "next/image";
import type { ReactNode } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { LogoMark } from "~/components/logo";
import { StatusBadge } from "~/components/status-badge";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { Button, buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";

import { storeInitials } from "../store-initials";
import type { StoreCardData } from "../types";

const ONE_DECIMAL = { minimumFractionDigits: 1, maximumFractionDigits: 1 };
/** 18400 → "18.4K", from `from` up. */
const compact = (value: number, from: number) =>
  value >= from
    ? ({ notation: "compact", maximumFractionDigits: 1 } as const)
    : undefined;

/** The one store card (PRD §12.10): home slider and stores index. */
export function StoreCard({ store }: { store: StoreCardData }) {
  const t = useT("store");
  const { name, rating, salesCount, productCount, likes } = store;
  const href = `/stores/${store.slug}`;
  return (
    <article className="border-border bg-background hover:border-badge-border flex h-full flex-col gap-3.5 rounded-2xl border p-4 transition-[border-color,box-shadow] duration-250 hover:shadow-[0_6px_18px_-8px_rgb(15_16_18/0.12)] motion-reduce:transition-none">
      <div className="flex min-w-0 items-center gap-3">
        <StoreLogo store={store} />
        <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
          <div className="flex min-w-0 items-center gap-1.5">
            <h3 className="min-w-0 truncate text-[15px] leading-normal font-bold">
              <Link
                href={href}
                className="hover:text-link focus-visible:ring-ring rounded-sm transition-colors duration-200 outline-none focus-visible:ring-2"
              >
                {name}
              </Link>
            </h3>
            {store.isPlatform && (
              <StatusBadge tone="ok" size="sm">
                {t("official")}
              </StatusBadge>
            )}
          </div>
          <p className="text-faint flex min-w-0 items-center gap-1 text-xs">
            <Icon icon={Location01Icon} size={13} className="shrink-0" />
            <span className="truncate">
              {t("place", { city: store.city, country: store.country })}
            </span>
          </p>
        </div>
      </div>
      <p className="text-ink-hover line-clamp-2 h-10 text-[13px] leading-5">
        {store.description}
      </p>
      {/* Columns as wide as their text: Persian writes "11.8K" as a word. */}
      <dl className="border-border mt-auto grid grid-cols-[auto_auto_auto] border-t pt-3">
        <Stat
          label={
            rating.count > 0
              ? t.rich("ratings", {
                  count: rating.count,
                  n: () => (
                    <AnimatedNumber
                      value={rating.count}
                      options={compact(rating.count, 1000)}
                    />
                  ),
                })
              : t("noRatings")
          }
        >
          <Icon
            icon={StarIcon}
            size={12}
            className="text-star [&_path]:fill-current"
          />
          {rating.count > 0 ? (
            <AnimatedNumber value={rating.avg} options={ONE_DECIMAL} />
          ) : (
            t("new")
          )}
        </Stat>
        <Stat label={t("sales")} divided>
          <AnimatedNumber
            value={salesCount}
            options={compact(salesCount, 10_000)}
          />
        </Stat>
        <Stat label={t("products")} divided>
          <AnimatedNumber value={productCount} />
        </Stat>
      </dl>
      <div className="flex gap-2">
        <Link
          href={href}
          className={cn(
            buttonVariants(),
            "group/view h-10 min-w-0 flex-1 gap-1 px-2 text-[13px] font-semibold before:absolute before:inset-x-0 before:-inset-y-0.5",
          )}
        >
          <Ripple />
          {t("view")}
          <span className="sr-only">: {name}</span>
          <Icon
            icon={ArrowRight01Icon}
            size={14}
            flip
            className="transition-transform duration-300 group-hover/view:translate-x-[3px] motion-reduce:transition-none rtl:group-hover/view:-translate-x-[3px]"
          />
        </Link>
        {/* shortcut: only the count, until stores can be liked (6B). */}
        <Button
          variant="ghost"
          disabled
          aria-label={t("like", { name, count: likes })}
          className="h-10 gap-[5px] px-2.5 text-[13px] font-semibold"
        >
          <Icon icon={FavouriteIcon} size={18} />
          <AnimatedNumber value={likes} options={compact(likes, 10_000)} />
        </Button>
      </div>
    </article>
  );
}

/** A card before its store is there: the same boxes at the same heights. */
export function StoreCardSkeleton() {
  return (
    <div
      aria-hidden
      className="border-border bg-background flex h-full flex-col gap-3.5 rounded-2xl border p-4"
    >
      <div className="flex items-center gap-3">
        <Skeleton className="size-13 shrink-0 rounded-[15px]" />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton className="h-4 w-3/5" />
          <Skeleton className="h-3 w-2/5" />
        </div>
      </div>
      <div className="flex h-10 flex-col justify-evenly">
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-2/3" />
      </div>
      <div className="border-border grid grid-cols-3 gap-3 border-t pt-3">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="flex h-[39.5px] flex-col justify-evenly">
            <Skeleton className="h-3.5 w-10" />
            <Skeleton className="h-2.5 w-14" />
          </div>
        ))}
      </div>
      <div className="flex gap-2">
        <Skeleton className="h-10 flex-1 rounded-lg" />
        <Skeleton className="h-10 w-14 rounded-lg" />
      </div>
    </div>
  );
}

function StoreLogo({ store }: { store: StoreCardData }) {
  if (store.logo) {
    return (
      <Image
        src={store.logo}
        alt=""
        width={52}
        height={52}
        draggable={false}
        className="size-13 shrink-0 rounded-[15px] object-cover"
      />
    );
  }
  if (store.isPlatform) return <LogoMark size={52} />;
  return (
    <span
      aria-hidden
      className="font-display bg-grouped text-ink-hover grid size-13 shrink-0 place-items-center rounded-[15px] text-lg font-bold"
    >
      {storeInitials(store.name)}
    </span>
  );
}

function Stat({
  label,
  divided = false,
  children,
}: {
  label: ReactNode;
  divided?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex flex-col-reverse justify-end gap-0.5",
        divided && "border-border border-s ps-3",
      )}
    >
      <dt className="text-muted-foreground text-[11px] whitespace-nowrap">
        {label}
      </dt>
      <dd className="flex items-center gap-[3px] text-sm leading-normal font-bold whitespace-nowrap">
        {children}
      </dd>
    </div>
  );
}
