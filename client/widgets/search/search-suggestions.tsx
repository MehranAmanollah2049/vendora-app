import { ArrowRight01Icon, Search01Icon } from "@hugeicons/core-free-icons";
import { AnimatePresence } from "motion/react";
import Image from "next/image";
import type { ReactNode } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { compact } from "~/lib/numbers";
import { MovingRow } from "~/components/moving";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { Match } from "~/modules/search/components/match";
import { useTrending } from "~/modules/search/queries";
import type { Suggestions } from "~/modules/search/types";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";

import { CHIP, resultsPath, TrendingTerms } from "./search-start";

const PILL = cn(CHIP, "h-9 gap-2 px-3.5 text-sm");
const ROW =
  "text-ink-hover hover:bg-muted focus-visible:bg-muted focus-visible:ring-ring relative flex items-center gap-3 rounded-xl py-1.5 text-sm transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset";

/** Under the field while typing (boards `HeaderSearch`, `HeaderSearchNone`
 * and their phone versions). */
export function SearchSuggestions({
  q,
  found,
  full,
  onLeave,
}: {
  /** What is in the field now. */
  q: string;
  /** The last answer; none when the server can't be reached. */
  found: (Suggestions & { q: string }) | undefined;
  full: boolean;
  onLeave: (term?: string) => void;
}) {
  const t = useT();
  const { products = [], categories = [], brands = [] } = found ?? {};
  const nothing =
    found && products.length + categories.length + brands.length === 0;
  // Phones have no box behind a row, so its text lines up with the titles.
  const row = cn(ROW, full ? "px-0" : "px-2");
  return (
    <div
      className={cn(
        "flex flex-col gap-1.5",
        full ? "px-4 pt-2 pb-4" : "pt-1 pb-3",
      )}
    >
      {nothing ? (
        <NoMatch q={found.q} full={full} onLeave={onLeave} />
      ) : (
        <>
          {products.length > 0 && (
            <Section title={t("shell.products")} full={full}>
              <ul>
                <AnimatePresence initial={false}>
                  {products.map(({ id, slug, title, image, price }) => (
                    <MovingRow as="li" key={id}>
                      <Link
                        href={`/p/${id}/${slug}`}
                        onClick={() => onLeave()}
                        className={cn(row, "min-h-13")}
                      >
                        <Ripple />
                        <span className="border-border bg-background grid size-10 shrink-0 place-items-center rounded-lg border">
                          {image && (
                            <Image
                              src={image}
                              alt=""
                              width={32}
                              height={32}
                              className="size-8 object-contain"
                            />
                          )}
                        </span>
                        {/* Two lines in RTL: cutting the English name in a
                            Persian title would hide its start. */}
                        <span className="min-w-0 flex-1 truncate leading-5 rtl:line-clamp-2 rtl:whitespace-normal">
                          <Match text={title} q={q} />
                        </span>
                        {price === null ? (
                          <span className="text-faint text-[13px]">
                            {t("product.outOfStock")}
                          </span>
                        ) : (
                          <AnimatedNumber
                            value={price}
                            money
                            className="font-price text-foreground font-bold"
                          />
                        )}
                      </Link>
                    </MovingRow>
                  ))}
                </AnimatePresence>
              </ul>
            </Section>
          )}
          {categories.length > 0 && (
            <Section title={t("shell.categories")} full={full}>
              <ul>
                <AnimatePresence initial={false}>
                  {categories.map(({ slug, name, parent }) => (
                    <MovingRow as="li" key={slug}>
                      <Link
                        href={`${resultsPath(q)}&category=${slug}`}
                        onClick={() => onLeave(q)}
                        className={cn(row, "min-h-11")}
                      >
                        <Ripple />
                        <Icon
                          icon={Search01Icon}
                          size={18}
                          className="text-faint"
                        />
                        <span className="min-w-0 flex-1 truncate">
                          <b className="text-foreground font-bold">{name}</b>{" "}
                          {parent && (
                            <small className="text-faint text-[13px]">
                              {t("search.inCategory", { name: parent })}
                            </small>
                          )}
                        </span>
                        <Icon
                          icon={ArrowRight01Icon}
                          size={16}
                          flip
                          className="text-faint"
                        />
                      </Link>
                    </MovingRow>
                  ))}
                </AnimatePresence>
              </ul>
            </Section>
          )}
          {brands.length > 0 && (
            <Section title={t("shell.brands")} full={full}>
              <ul className={cn("flex flex-wrap gap-2", !full && "px-2")}>
                <AnimatePresence initial={false}>
                  {brands.map(({ slug, name, productCount }) => (
                    <MovingRow as="li" key={slug}>
                      <Link
                        href={`/brands/${slug}`}
                        onClick={() => onLeave()}
                        className={cn(PILL, "font-semibold")}
                      >
                        <Ripple />
                        {name}
                        <small className="text-faint text-xs font-normal">
                          {t.rich("search.count", {
                            count: productCount,
                            n: () => (
                              <AnimatedNumber
                                value={productCount}
                                options={compact(productCount, 1000)}
                              />
                            ),
                          })}
                        </small>
                      </Link>
                    </MovingRow>
                  ))}
                </AnimatePresence>
              </ul>
            </Section>
          )}
          <Link
            href={resultsPath(q)}
            onClick={() => onLeave(q)}
            className="group text-link hover:text-link-hover focus-visible:ring-ring relative mt-1 flex h-11 items-center justify-center gap-0.5 border-t text-sm font-semibold transition-colors duration-200 outline-none focus-visible:rounded-lg focus-visible:ring-2 focus-visible:ring-inset"
          >
            <span className="truncate">{t("search.all", { q })}</span>
            <Icon
              icon={ArrowRight01Icon}
              size={16}
              flip
              className="transition-transform duration-300 group-hover:translate-x-[3px] rtl:group-hover:-translate-x-[3px]"
            />
          </Link>
        </>
      )}
    </div>
  );
}

/** Until the first suggestions are there, as tall as a usual answer. */
export function SuggestionsSkeleton({ full }: { full: boolean }) {
  const title = <Skeleton className="mt-1 mb-2.5 h-3 w-16" />;
  const section = cn("py-1 [&+div]:border-t [&+div]:pt-2.5", !full && "px-2");
  return (
    <div
      className={cn("flex flex-col gap-1.5", full ? "px-4 pt-2 pb-4" : "pb-3")}
    >
      <div className={section}>
        {title}
        {["w-3/5", "w-2/5", "w-1/2", "w-2/5"].map((width, i) => (
          <div key={i} className="flex h-13 items-center gap-3">
            <Skeleton className="size-10 shrink-0 rounded-lg" />
            <span className="flex-1">
              <Skeleton className={cn("h-3.5", width)} />
            </span>
            <Skeleton className="h-3.5 w-16" />
          </div>
        ))}
      </div>
      <div className={section}>
        {title}
        {["w-2/5", "w-1/2", "w-1/3"].map((width) => (
          <div key={width} className="flex h-11 items-center gap-3">
            <Skeleton className="size-[18px] shrink-0 rounded-full" />
            <Skeleton className={cn("h-3.5", width)} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex h-11 items-center justify-center border-t">
        <Skeleton className="h-3.5 w-44" />
      </div>
    </div>
  );
}

function Section({
  title,
  full,
  children,
}: {
  title: string;
  full: boolean;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col py-1 [&+section]:border-t [&+section]:pt-2.5">
      <h3
        className={cn(
          "text-faint pb-1.5 font-sans text-xs font-semibold",
          !full && "px-2",
        )}
      >
        {title}
      </h3>
      {children}
    </section>
  );
}

function NoMatch({
  q,
  full,
  onLeave,
}: {
  q: string;
  full: boolean;
  onLeave: (term: string) => void;
}) {
  const t = useT("search");
  const { data } = useTrending();
  return (
    <>
      <div className="flex flex-col items-center gap-1.5 px-4 pt-6 pb-5 text-center">
        <span className="bg-muted text-muted-foreground mb-1 grid size-12 place-items-center rounded-[14px]">
          <Icon icon={Search01Icon} size={22} />
        </span>
        <p className="text-[15px] font-bold break-words">{t("none", { q })}</p>
        <p className="text-muted-foreground text-[13px] leading-normal">
          {t("noneHint")}
        </p>
      </div>
      {data && data.terms.length > 0 && (
        <div className={cn("border-t pb-3", !full && "px-2")}>
          <h3 className="text-faint pt-3 pb-1.5 font-sans text-xs font-semibold">
            {t("trending")}
          </h3>
          <TrendingTerms
            terms={data.terms}
            onLeave={onLeave}
            className={cn(PILL, "font-medium")}
          />
        </div>
      )}
    </>
  );
}
