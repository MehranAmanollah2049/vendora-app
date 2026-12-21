"use client";

import { Switch } from "@base-ui/react/switch";
import {
  AlertCircleIcon,
  GitCompareIcon,
  PlusSignIcon,
} from "@hugeicons/core-free-icons";
import { parseAsArrayOf, parseAsString, useQueryState } from "nuqs";
import { useEffect, useState } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { Breadcrumb } from "~/components/breadcrumb";
import { EmptyState } from "~/components/empty-state";
import { SwitchTrack } from "~/components/filter-controls";
import { Swap } from "~/components/swap";
import { useHydrated } from "~/hooks/use-hydrated";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { ApiError } from "~/lib/api-client";
import { cn } from "~/lib/utils";
import { rowOf } from "~/modules/products/compare";
import {
  clearTray,
  removeFromTray,
  setTray,
  useCompareLimit,
  useTray,
} from "~/modules/products/compare-tray";
import { useComparison } from "~/modules/products/queries";
import type { ComparedProduct, Comparison } from "~/modules/products/types";
import { Button, buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import { CompareTable } from "~/widgets/compare/compare-table";
import { CompareTiles } from "~/widgets/compare/compare-tiles";
import type { CompareGroup } from "~/widgets/compare/parts";
import { useLeafName } from "~/widgets/compare/use-leaf-name";
import { Verdict } from "~/widgets/compare/verdict";
import { BackButton } from "~/widgets/phone-bars/back-button";
import { PageActions } from "~/widgets/phone-bars/page-actions";

/** `/compare?ids=…` (PRD §12.12, boards `Compare` and `MobileCompare`). Without
 * ids it shows what is in the tray. */
export function CompareView({ loaded }: { loaded?: Comparison }) {
  const t = useT("compare");
  const hydrated = useHydrated();
  const tray = useTray();
  const limit = useCompareLimit();
  const [asked, setAsked] = useQueryState("ids", parseAsArrayOf(parseAsString));
  const [onlyDifferences, setOnlyDifferences] = useState(false);

  const trayIds = tray.items.map((item) => item.id);
  const ids = asked ?? trayIds;
  // The address can always be shared.
  const missing = asked === null && trayIds.length > 1 ? trayIds.join() : null;
  useEffect(() => {
    if (missing) void setAsked(missing.split(","));
  }, [missing, setAsked]);

  const { data, error, isPending, refetch } = useComparison(ids, loaded);
  const products = (data?.products ?? [])
    .filter((p) => ids.includes(p.id))
    .slice(0, limit);
  const state =
    ids.length < 2 || (error instanceof ApiError && error.status === 422)
      ? "empty"
      : error && !data
        ? "error"
        : isPending
          ? "loading"
          : products.length < 2
            ? "empty"
            : "ready";

  const category = data?.category ?? tray.category;
  const name = useLeafName(category?.slug, category?.name ?? "");
  const remove = (id: string) => {
    removeFromTray(id);
    void setAsked(ids.filter((other) => other !== id));
  };
  const clear = () => {
    clearTray();
    void setAsked([]);
  };
  // The tray goes on with what is on this page.
  const add =
    data && products.length < limit
      ? () =>
          setTray({
            category: data.category,
            items: products.map(({ id, title, image }) => ({
              id,
              title,
              image,
            })),
          })
      : undefined;

  const count = state === "ready" && (
    <span>
      {name} ·{" "}
      {t.rich("count", {
        count: products.length,
        n: () => <AnimatedNumber value={products.length} />,
      })}
    </span>
  );
  const toggle = (className: string) => (
    <Switch.Root
      checked={onlyDifferences}
      onCheckedChange={setOnlyDifferences}
      nativeButton
      render={<button type="button" />}
      className={cn(
        "group/row focus-visible:ring-ring relative flex items-center gap-2.5 overflow-hidden rounded-lg text-sm font-medium outline-none focus-visible:ring-2",
        className,
      )}
    >
      <Ripple />
      {t("onlyDifferences")}
      <SwitchTrack />
    </Switch.Root>
  );
  const groups = data ? groupsOf(data, products, t) : [];
  return (
    <div data-compare-page className="flex flex-col">
      <div className="bg-background border-border sticky top-0 z-30 border-b pt-[env(safe-area-inset-top)] md:hidden">
        <div className="flex h-13 items-center gap-1 ps-1.5 pe-2">
          <BackButton
            href={category ? `/categories/${category.slug}` : "/products"}
          />
          <h1 className="font-display flex-1 text-[17px] font-bold">
            {t("title")}
          </h1>
          <PageActions />
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-[1320px] flex-col md:gap-[18px] md:px-6 md:pt-5 md:pb-14">
        <div className="max-md:hidden">
          <Breadcrumb page={t("title")} />
        </div>
        <div className="flex min-h-14 flex-wrap items-center gap-4 max-md:hidden">
          <div className="flex flex-col gap-1">
            <h1 className="text-[28px] leading-tight font-bold ltr:tracking-[-0.03em]">
              {t("heading")}
            </h1>
            <p className="text-muted-foreground min-h-5 text-sm">{count}</p>
          </div>
          {state === "ready" && (
            <div className="ms-auto flex items-center gap-2">
              {toggle("h-10 px-2")}
              <Button variant="secondary" size="sm" onClick={clear}>
                {t("clearAll")}
              </Button>
            </div>
          )}
        </div>
        {hydrated || state !== "empty" ? (
          <Swap id={state} className="flex flex-col md:gap-[18px]">
            {state === "loading" && <CompareSkeleton columns={ids.length} />}
            {state === "error" && (
              <EmptyState
                icon={AlertCircleIcon}
                title={t("failed")}
                action={
                  <Button variant="secondary" onClick={() => void refetch()}>
                    {t("retry")}
                  </Button>
                }
              />
            )}
            {state === "empty" && (
              <EmptyState
                icon={GitCompareIcon}
                title={t("emptyTitle")}
                description={t("emptyText")}
                action={
                  <Link
                    href={
                      category ? `/categories/${category.slug}` : "/products"
                    }
                    className={buttonVariants({ className: "font-semibold" })}
                  >
                    <Ripple />
                    {category ? t("browse", { name }) : t("browseAll")}
                  </Link>
                }
              />
            )}
            {state === "ready" && data && (
              <>
                <div className="border-muted flex flex-col gap-1 border-b-8 px-4 pt-3 pb-2 md:hidden">
                  <div className="text-muted-foreground flex min-h-9 items-center justify-between gap-2 text-[13px]">
                    {count}
                    <span className="flex gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={clear}
                        className={add ? undefined : "-me-3"}
                      >
                        {t("clearAll")}
                      </Button>
                      {add && (
                        <Link
                          href={`/categories/${data.category.slug}`}
                          onClick={add}
                          className={buttonVariants({
                            variant: "secondary",
                            size: "sm",
                            className: "gap-1.5 font-semibold",
                          })}
                        >
                          <Ripple />
                          <Icon icon={PlusSignIcon} size={16} />
                          {t("addShort")}
                        </Link>
                      )}
                    </span>
                  </div>
                  {/* The press fill reaches past the text, which stays on the page's
                      16px edge. */}
                  {toggle("-mx-2 h-11 justify-between px-2")}
                </div>
                <div className="md:hidden">
                  <CompareTiles
                    products={products}
                    groups={groups}
                    onlyDifferences={onlyDifferences}
                    onRemove={remove}
                  />
                </div>
                <div className="max-md:hidden">
                  <CompareTable
                    products={products}
                    groups={groups}
                    onlyDifferences={onlyDifferences}
                    category={{ slug: data.category.slug, name }}
                    onRemove={remove}
                    onAdd={add}
                  />
                </div>
                <Verdict
                  products={products}
                  rows={groups.flatMap((group) => group.rows)}
                />
              </>
            )}
          </Swap>
        ) : (
          // Until the tray is read; the room of the empty state.
          <div className="min-h-[300px]" />
        )}
      </div>
    </div>
  );
}

/** The brand and the sellers first, then the category's own groups. */
function groupsOf(
  { groups }: Comparison,
  products: ComparedProduct[],
  t: ReturnType<typeof useT>,
): CompareGroup[] {
  const brand = { key: "brand", name: t("brand"), better: null };
  const sellers = { key: "sellers", name: t("sellers"), better: null };
  return [
    {
      name: t("overview"),
      rows: [
        rowOf(
          brand,
          products.map(
            (p) =>
              p.brand && { ...brand, type: "text", values: [p.brand.name] },
          ),
        ),
        rowOf(
          sellers,
          products.map((p) => ({
            ...sellers,
            type: "number",
            value: p.sellerCount,
            unit: null,
          })),
        ),
      ],
    },
    ...groups
      .map(({ name, attributes }) => ({
        name,
        // Without those only a removed product had.
        rows: attributes
          .filter(({ key }) => products.some((p) => p.specs[key]))
          .map((attribute) =>
            rowOf(
              attribute,
              products.map((p) => p.specs[attribute.key] ?? null),
            ),
          ),
      }))
      .filter((group) => group.rows.length > 0),
  ];
}

function CompareSkeleton({ columns }: { columns: number }) {
  const cells = Array.from({ length: columns }, (_, i) => i);
  return (
    <div
      aria-hidden
      className="border-border flex flex-col gap-6 p-4 md:rounded-2xl md:border"
    >
      <div className="flex gap-2 md:gap-8 md:ps-[200px]">
        {cells.map((i) => (
          <div key={i} className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-18 rounded-xl md:h-[132px]" />
            <Skeleton className="h-3.5 w-11/12" />
            <Skeleton className="h-3.5 w-3/5" />
            <Skeleton className="h-5 w-16" />
            <Skeleton className="h-10 rounded-lg max-md:hidden" />
          </div>
        ))}
      </div>
      {Array.from({ length: 6 }, (_, row) => (
        <div key={row} className="flex flex-col gap-2 md:flex-row md:gap-8">
          <Skeleton className="h-3.5 w-24 shrink-0 md:me-[72px]" />
          <div className="flex flex-1 gap-2 md:gap-8">
            {cells.map((i) => (
              <Skeleton
                key={i}
                className="h-12 flex-1 rounded-xl md:h-4 md:rounded-sm"
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
