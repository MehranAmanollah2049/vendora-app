"use client";

import { ArrowRight01Icon, Home01Icon } from "@hugeicons/core-free-icons";

import { PHONE_QUERY, useMediaQuery } from "~/hooks/use-media-query";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { CategoryIcon } from "~/modules/categories/components/category-icon";
import { CategoryTree } from "~/modules/categories/components/category-tree";
import { Button, buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import { SearchForm } from "~/widgets/site-header/search-form";
import {
  ACTION,
  RED_ACTION,
  StatusPage,
} from "~/widgets/status-page/status-page";

const CATEGORIES_SHOWN = 6;

// Cards in 3 columns; on phones one framed list.
const LIST =
  "md:grid md:grid-cols-3 md:gap-2 max-md:border max-md:rounded-[14px] max-md:divide-y max-md:overflow-hidden";
const CARD = "flex min-h-14 items-center gap-3 px-3.5 md:rounded-xl md:border";

/** The 404 page (PRD §12.15, boards `NotFound` and `MobileNotFound`). */
export function NotFoundView() {
  const t = useT();
  const phone = useMediaQuery(PHONE_QUERY);
  return (
    <StatusPage
      code={404}
      eyebrow={t("notFound.eyebrow")}
      title={t("notFound.title")}
      text={t("notFound.text")}
    >
      <SearchForm
        hint={phone ? undefined : t("notFound.searchHint")}
        className="mt-7 w-full md:max-w-[520px]"
        fieldClassName="bg-background focus-within:border-foreground focus-within:ring-foreground/6 h-13 gap-2.5 rounded-[14px] border ps-4 pe-1.5 text-base transition-[border-color,box-shadow] focus-within:ring-4 md:text-[15px]"
      >
        <Button type="submit" className="h-10 font-semibold">
          {t("shell.search")}
        </Button>
      </SearchForm>
      <div className="mt-5 flex gap-2.5 max-md:w-full">
        <Link href="/" className={cn(buttonVariants(), RED_ACTION)}>
          <Ripple />
          <Icon icon={Home01Icon} size={18} />
          {t("notFound.home")}
        </Link>
        <Link
          href="/deals"
          className={cn(
            buttonVariants({ variant: "secondary" }),
            ACTION,
            "max-md:hidden",
          )}
        >
          <Ripple />
          {t("notFound.deals")}
        </Link>
      </div>
      <h2 className="mt-11 mb-3 font-sans text-sm font-semibold">
        {t("notFound.popular")}
      </h2>
      <div className="w-full">
        <CategoryTree skeleton={<CardsSkeleton />}>
          {(tree) => (
            <ul className={LIST}>
              {tree
                .slice(0, CATEGORIES_SHOWN)
                .map(({ slug, shortName, icon }) => (
                  <li key={slug}>
                    <Link
                      href={`/categories/${slug}`}
                      className={cn(
                        CARD,
                        "hover:bg-muted focus-visible:ring-ring relative text-start text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset",
                      )}
                    >
                      <Ripple />
                      <span className="bg-muted grid size-8 shrink-0 place-items-center rounded-[9px]">
                        <CategoryIcon name={icon} size={18} />
                      </span>
                      <span className="min-w-0 flex-1 truncate">
                        {shortName}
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
          )}
        </CategoryTree>
      </div>
    </StatusPage>
  );
}

function CardsSkeleton() {
  return (
    <div className={LIST}>
      {Array.from({ length: CATEGORIES_SHOWN }, (_, i) => (
        <div key={i} className={CARD}>
          <Skeleton className="size-8 rounded-[9px]" />
          <Skeleton className="h-3.5 w-24" />
        </div>
      ))}
    </div>
  );
}
