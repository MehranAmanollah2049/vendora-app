"use client";

import { Tick02Icon } from "@hugeicons/core-free-icons";
import type {
  InfiniteData,
  UseInfiniteQueryResult,
} from "@tanstack/react-query";
import { useEffect, useRef, type ReactNode } from "react";

import { Swap } from "~/components/swap";
import { useT } from "~/i18n/use-t";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";

type EndlessQuery = Pick<
  UseInfiniteQueryResult<InfiniteData<{ meta: { nextCursor: string | null } }>>,
  | "data"
  | "isFetching"
  | "isFetchingNextPage"
  | "isFetchNextPageError"
  | "isPlaceholderData"
  | "fetchNextPage"
>;

/** Not `hasNextPage`: that is already about the list being loaded while the
 * old one is still shown. */
export const hasMore = ({ data }: Pick<EndlessQuery, "data">) =>
  Boolean(data?.pages.at(-1)?.meta.nextCursor);

/** Under a list: loads the next page before its end is reached (PRD §4.17),
 * offers to try again, or says that was all. */
export function ListEnd({
  query,
  loading,
  children,
}: {
  query: EndlessQuery;
  /** For screen readers, while the next page loads. */
  loading: string;
  /** "You've seen all 12 products". */
  children: ReactNode;
}) {
  const t = useT();
  const {
    isFetching,
    isFetchingNextPage,
    isFetchNextPageError,
    isPlaceholderData,
    fetchNextPage,
  } = query;
  const more = hasMore(query);
  const end = useRef<HTMLDivElement>(null);
  const ready =
    more && !isFetching && !isFetchNextPageError && !isPlaceholderData;
  useEffect(() => {
    if (!ready || !end.current) return;
    // Starts over after each page, so a tall screen keeps filling up.
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry!.isIntersecting) {
          void fetchNextPage({ cancelRefetch: false });
        }
      },
      { rootMargin: "0px 0px 600px 0px" },
    );
    observer.observe(end.current);
    return () => observer.disconnect();
  }, [ready, fetchNextPage]);

  return (
    <div
      ref={end}
      className="text-muted-foreground grid min-h-16 place-items-center pt-2 text-[13px]"
    >
      <Swap
        id={isFetchNextPageError ? "error" : more ? "more" : "end"}
        className="flex items-center gap-2"
      >
        {isFetchNextPageError ? (
          <>
            <span role="alert">{t("list.moreFailed")}</span>
            <Button
              variant="secondary"
              size="sm"
              loading={isFetchingNextPage}
              onClick={() => void fetchNextPage()}
            >
              {t("auth.code.retry")}
            </Button>
          </>
        ) : more ? (
          <span role="status" className="sr-only">
            {isFetchingNextPage && loading}
          </span>
        ) : (
          <>
            <Icon icon={Tick02Icon} size={16} className="text-like" />
            <span>{children}</span>
          </>
        )}
      </Swap>
    </div>
  );
}
