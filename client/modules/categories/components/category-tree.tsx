"use client";

import { AlertCircleIcon, GridViewIcon } from "@hugeicons/core-free-icons";
import type { ReactNode } from "react";

import { EmptyState } from "~/components/empty-state";
import { Swap } from "~/components/swap";
import { useT } from "~/i18n/use-t";
import { Button } from "~/ui/button";

import { useCategories } from "../queries";
import type { TopCategory } from "../types";

/** The category tree, or why it isn't here: loading, failed or empty. */
export function CategoryTree({
  skeleton,
  children,
}: {
  skeleton: ReactNode;
  /** Gets at least one category. */
  children: (tree: TopCategory[]) => ReactNode;
}) {
  const t = useT();
  const { data, isError, isFetching, refetch } = useCategories();
  return (
    <Swap
      id={
        data?.length ? "ready" : data ? "empty" : isError ? "error" : "loading"
      }
    >
      {data?.length ? (
        children(data)
      ) : data ? (
        <EmptyState
          icon={GridViewIcon}
          title={t("categories.emptyTitle")}
          description={t("categories.emptyText")}
        />
      ) : isError ? (
        <EmptyState
          icon={AlertCircleIcon}
          title={t("categories.loadFailed")}
          action={
            <Button
              variant="secondary"
              loading={isFetching}
              onClick={() => void refetch()}
            >
              {t("auth.code.retry")}
            </Button>
          }
        />
      ) : (
        skeleton
      )}
    </Swap>
  );
}
