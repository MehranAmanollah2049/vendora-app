import {
  Cancel01Icon,
  ChartIncreaseIcon,
  Clock01Icon,
} from "@hugeicons/core-free-icons";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import type { ReactNode } from "react";

import { Collapse } from "~/components/collapse";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { useTrending } from "~/modules/search/queries";
import {
  removeRecentSearch,
  useRecentSearches,
} from "~/modules/search/recent-searches";
import type { Trending } from "~/modules/search/types";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";

export const resultsPath = (q: string) =>
  `/products?q=${encodeURIComponent(q)}`;

export const CHIP =
  "border-border hover:border-foreground hover:bg-muted focus-visible:ring-ring relative flex items-center rounded-full border transition-colors duration-200 outline-none focus-visible:ring-2";
const TERM = cn(CHIP, "h-[34px] gap-1.5 px-3.5 text-[13px]");

/** An empty search box: recent and trending searches, and on desktop the
 * promo. */
export function SearchStart({
  full,
  onLeave,
}: {
  full: boolean;
  onLeave: (term?: string) => void;
}) {
  const t = useT("search");
  const recent = useRecentSearches();
  const { data, isPending } = useTrending();
  return (
    <div
      className={cn(
        "flex flex-col",
        full ? "px-3.5 pt-1.5 pb-6" : "px-1.5 pb-5",
      )}
    >
      <Collapse show={recent.length > 0}>
        <Section title={t("recent")}>
          <RecentTerms terms={recent} onLeave={onLeave} />
        </Section>
      </Collapse>
      {isPending && (
        <Section title={t("trending")}>
          <div className="flex flex-wrap gap-2">
            {["w-28", "w-32", "w-30", "w-24", "w-30", "w-32"].map(
              (width, i) => (
                <Skeleton
                  key={i}
                  className={cn("h-[34px] rounded-full", width)}
                />
              ),
            )}
          </div>
        </Section>
      )}
      {data && data.terms.length > 0 && (
        <Section title={t("trending")}>
          <TrendingTerms
            terms={data.terms}
            onLeave={onLeave}
            className={TERM}
            icon={
              <Icon
                icon={ChartIncreaseIcon}
                size={15}
                className={full ? "text-brand" : "text-faint"}
              />
            }
          />
        </Section>
      )}
      {!full && data?.banner && (
        <Promo banner={data.banner} onLeave={() => onLeave()} />
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5 px-0.5 pt-3 pb-2">
      <h3 className="text-sm font-bold">{title}</h3>
      {children}
    </section>
  );
}

export function TrendingTerms({
  terms,
  onLeave,
  className,
  icon,
}: {
  terms: string[];
  onLeave: (term: string) => void;
  className: string;
  icon?: ReactNode;
}) {
  return (
    <ul className="flex flex-wrap gap-2">
      {terms.map((term) => (
        <li key={term}>
          <Link
            href={resultsPath(term)}
            onClick={() => onLeave(term)}
            className={className}
          >
            <Ripple />
            {icon}
            <bdi>{term}</bdi>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function RecentTerms({
  terms,
  onLeave,
}: {
  terms: string[];
  onLeave: (term: string) => void;
}) {
  const t = useT("search");
  const reduce = useReducedMotion();
  return (
    <ul className="relative flex flex-wrap gap-2">
      <AnimatePresence initial={false} mode="popLayout">
        {terms.map((term) => (
          <motion.li
            key={term}
            layout={reduce ? false : "position"}
            exit={{ scale: 0 }}
            transition={{
              duration: reduce ? 0 : 0.2,
              ease: [0.2, 0.8, 0.2, 1],
            }}
            className="relative max-w-full"
          >
            <Link
              href={resultsPath(term)}
              onClick={() => onLeave(term)}
              className={cn(TERM, "pe-9")}
            >
              <Ripple />
              <Icon icon={Clock01Icon} size={15} className="text-faint" />
              <bdi className="truncate">{term}</bdi>
            </Link>
            <button
              type="button"
              aria-label={t("remove", { q: term })}
              onClick={() => removeRecentSearch(term)}
              className="text-faint hover:text-foreground focus-visible:ring-ring absolute inset-y-0 end-0 grid w-9 place-items-center rounded-full transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset"
            >
              <Icon icon={Cancel01Icon} size={14} />
            </button>
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}

function Promo({
  banner: { title, image, link },
  onLeave,
}: {
  banner: NonNullable<Trending["banner"]>;
  onLeave: () => void;
}) {
  const t = useT("home");
  return (
    <Link
      href={link}
      onClick={onLeave}
      className="bg-primary text-primary-foreground focus-visible:ring-ring relative mx-0.5 mt-3 flex h-[150px] items-end justify-between gap-4 overflow-hidden rounded-[14px] px-6 py-5.5 outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
    >
      <Ripple />
      <span className="font-display min-w-0 flex-1 text-[22px] leading-tight font-bold text-balance">
        {title}
      </span>
      <Image
        src={image}
        alt=""
        width={120}
        height={120}
        draggable={false}
        className="size-30 self-center object-contain"
      />
      <span className="bg-background text-foreground flex h-[34px] shrink-0 items-center rounded-full px-4 text-[13px] font-semibold">
        {t("shopNow")}
      </span>
    </Link>
  );
}
