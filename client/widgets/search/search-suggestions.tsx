import { ArrowRight01Icon, Search01Icon } from "@hugeicons/core-free-icons";
import Image from "next/image";
import type { ReactNode } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { Glide } from "~/components/glide";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { Match } from "~/modules/search/components/match";
import { useTrending } from "~/modules/search/queries";
import type { Suggestions } from "~/modules/search/types";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";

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
    <Glide on={JSON.stringify(found ?? "")}>
      <div
        className={cn(
          "search-rise flex flex-col gap-1.5",
          full ? "px-4 py-2" : "pt-3",
        )}
      >
        {nothing ? (
          <NoMatch q={found.q} full={full} onLeave={onLeave} />
        ) : (
          <>
            {products.length > 0 && (
              <Section title={t("shell.products")} full={full}>
                <ul className="group/rows">
                  {products.map(({ id, slug, title, image, price }, i) => (
                    <li key={id}>
                      <Link
                        href={`/p/${id}/${slug}`}
                        onClick={() => onLeave()}
                        className={cn(
                          row,
                          "min-h-13",
                          // Lit until another row is pointed at.
                          i === 0 &&
                            !full &&
                            "bg-muted group-has-[a:focus-visible]/rows:not-focus-visible:bg-transparent group-has-[a:hover]/rows:not-hover:bg-transparent",
                        )}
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
                    </li>
                  ))}
                </ul>
              </Section>
            )}
            {categories.length > 0 && (
              <Section title={t("shell.categories")} full={full}>
                <ul>
                  {categories.map(({ slug, name, parent }) => (
                    <li key={slug}>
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
                    </li>
                  ))}
                </ul>
              </Section>
            )}
            {brands.length > 0 && (
              <Section title={t("shell.brands")} full={full}>
                <ul className={cn("flex flex-wrap gap-2", !full && "px-2")}>
                  {brands.map(({ slug, name, productCount }) => (
                    <li key={slug}>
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
                            n: () => <AnimatedNumber value={productCount} />,
                          })}
                        </small>
                      </Link>
                    </li>
                  ))}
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
    </Glide>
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
      <div className="flex flex-col items-center gap-1.5 px-4 pt-5 pb-2 text-center">
        <span className="bg-muted text-muted-foreground mb-1 grid size-12 place-items-center rounded-[14px]">
          <Icon icon={Search01Icon} size={22} />
        </span>
        <p className="text-[15px] font-bold break-words">{t("none", { q })}</p>
        <p className="text-muted-foreground text-[13px] leading-normal">
          {t("noneHint")}
        </p>
      </div>
      {data && data.terms.length > 0 && (
        <div className={cn("pb-2", !full && "px-2")}>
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
