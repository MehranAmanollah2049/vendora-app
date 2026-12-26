"use client";

import {
  Alert02Icon,
  ArrowLeft01Icon,
  GitMergeIcon,
  PackageIcon,
  PencilEdit02Icon,
  Tick02Icon,
  ViewIcon,
  ViewOffSlashIcon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import { useState, type ReactNode } from "react";

import { EmptyState } from "~/components/empty-state";
import { LANGUAGES } from "~/components/language-button";
import { LoadingText } from "~/components/loading-text";
import { RichText } from "~/components/rich-text";
import { StatusBadge } from "~/components/status-badge";
import { Swap } from "~/components/swap";
import { ADMIN_NAV } from "~/config/nav";
import { Link, useRouter } from "~/i18n/navigation";
import { routing, type Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatDayMonth } from "~/lib/dates";
import { formatMoney } from "~/lib/money";
import { formatNumber } from "~/lib/numbers";
import { cn } from "~/lib/utils";
import { useAdminProduct } from "~/modules/admin/queries";
import type { AdminProduct } from "~/modules/admin/types";
import { Button, buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import { SpecValue } from "~/widgets/product-page/key-features";
import { PanelPage } from "~/widgets/account-shell/panel-page";

import {
  MergeDialog,
  ProductBadge,
  RejectDialog,
  Thumb,
  useConfirm,
  useProductConfirms,
} from "./product-parts";
import { AutoTimer } from "./admin-parts";

const PANEL =
  "bg-background max-md:border-muted md:border-border min-w-0 max-md:border-t-8 md:rounded-2xl md:border";
const HEAD =
  "md:border-border flex items-center justify-between gap-2.5 px-4 pt-4 pb-3 md:min-h-[60px] md:border-b md:px-5 md:py-0";
const H2 = "text-[15px] font-bold md:text-[17px]";
/** A match this close is likely the same product (board `AdminProduct`). */
const LIKELY = 80;

/**
 * One product (PRD §12.8, boards `AdminProduct`, `MobileAdminProduct`): what
 * the seller sent (photos, specs, colors, description and its languages),
 * the duplicate check with Merge, and the decision: Approve, Edit first or
 * Reject. A live product's seller colors in review are decided here too.
 */
export function AdminProductView({ id }: { id: string }) {
  const t = useT("admin.products");
  const locale = useLocale() as Locale;
  const router = useRouter();
  const query = useAdminProduct(id);
  const { data: p, isPending, isError } = query;
  const [dialog, setDialog] = useState<"reject" | "merge">();
  const [into, setInto] = useState<string>();
  const state = isPending ? "loading" : isError ? "error" : "ready";
  const pending = p?.status === "pending";
  const by = p?.by ? p.by.name : t("byAdmin");
  const line =
    p && t("sentBy", { by, date: formatDayMonth(p.createdAt, locale) });

  const confirms = useProductConfirms(id, p?.title ?? "");
  const [confirmDialog, confirm] = useConfirm();
  const decide = (kind: "approve" | "hide" | "unhide") =>
    confirm(
      kind === "approve"
        ? confirms.approve(p?.by?.name ?? null)
        : confirms.visibility(kind === "hide"),
    );
  const merge = (target?: string) => {
    setInto(target);
    setDialog("merge");
  };

  return (
    <PanelPage
      title={t(pending ? "review" : "one")}
      back={ADMIN_NAV.products.href}
      heading={
        <div className="flex flex-col gap-2 max-md:hidden">
          <Link
            href={ADMIN_NAV.products.href}
            className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring -ms-1.5 inline-flex h-8 w-max items-center gap-1.5 rounded-lg ps-1.5 pe-2.5 text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2"
          >
            <Icon icon={ArrowLeft01Icon} size={18} flip />
            {t("all")}
          </Link>
          <div className="flex min-h-11 items-center justify-between gap-4">
            <div>
              <h1 className="text-[26px] font-bold">
                {t(pending || !p ? "review" : "one")}
              </h1>
              <span className="text-muted-foreground mt-1 block text-sm">
                <LoadingText text={line} className="w-64" />
              </span>
            </div>
            {p && (
              <span className="flex items-center gap-2">
                <AutoTimer at={p.autoAt} variant="pill" />
                <ProductBadge status={p.status} newColors={p.newColors} />
              </span>
            )}
          </div>
        </div>
      }
    >
      <Swap id={state}>
        {state === "loading" && <ProductSkeleton />}
        {state === "error" && (
          <EmptyState
            icon={PackageIcon}
            title={t("loadFailedOne")}
            action={
              <Button variant="secondary" onClick={() => void query.refetch()}>
                {t("retry")}
              </Button>
            }
          />
        )}
        {state === "ready" && p && (
          <>
            <div className="flex flex-wrap items-center gap-2 px-4 pt-3.5 md:hidden">
              <ProductBadge status={p.status} newColors={p.newColors} />
              <span className="text-muted-foreground text-[13px]">{line}</span>
              <AutoTimer at={p.autoAt} variant="pill" />
            </div>
            {pending && p.duplicates.some((d) => d.match >= LIKELY) && (
              <p className="bg-brand-soft text-link-hover mx-4 mt-3.5 flex items-start gap-2 rounded-xl px-3 py-2.5 text-[13px] leading-normal md:mx-0 md:mt-5">
                <Icon
                  icon={Alert02Icon}
                  size={16}
                  className="mt-0.5 shrink-0"
                />
                <span>
                  <b className="font-semibold">{t("dupWarn")}</b>{" "}
                  {t("dupWarnText", { by })}
                </span>
              </p>
            )}
            <div
              className={cn(
                "flex flex-col max-md:mt-3.5 md:mt-5 md:grid md:grid-cols-[minmax(0,1fr)_340px] md:items-start md:gap-5",
                pending && "max-md:pb-[calc(84px+env(safe-area-inset-bottom))]",
              )}
            >
              <div className="flex min-w-0 flex-col md:gap-5">
                <Head product={p} />
                <Specs product={p} />
                <ColorsAndText product={p} />
              </div>
              <aside className="md:below-header-6 flex flex-col md:sticky md:gap-4">
                <Duplicates product={p} onMerge={merge} />
                {pending ? (
                  <section
                    aria-label={t("decision")}
                    className={cn(PANEL, "flex flex-col gap-2.5 p-4 md:p-5")}
                  >
                    <Button
                      size="lg"
                      onClick={() => decide("approve")}
                      className="max-md:hidden"
                    >
                      <Icon icon={Tick02Icon} size={18} />
                      {t("approve")}
                    </Button>
                    <div className="grid grid-cols-2 gap-2.5 max-md:grid-cols-1">
                      <Link
                        href={`${ADMIN_NAV.products.href}/${id}/edit`}
                        className={buttonVariants({
                          variant: "secondary",
                          size: "lg",
                        })}
                      >
                        <Ripple />
                        <Icon icon={PencilEdit02Icon} size={18} />
                        {t("editFirst")}
                      </Link>
                      <Button
                        variant="secondary"
                        size="lg"
                        onClick={() => setDialog("reject")}
                        className="text-link max-md:hidden"
                      >
                        {t("rejectAction")}
                      </Button>
                    </div>
                    <p className="text-muted-foreground text-xs leading-normal">
                      {t("decideFine")}
                    </p>
                  </section>
                ) : (
                  p.status !== "merged" && (
                    <section
                      aria-label={t("manage")}
                      className={cn(PANEL, "flex flex-col gap-2.5 p-4 md:p-5")}
                    >
                      <Link
                        href={`${ADMIN_NAV.products.href}/${id}/edit`}
                        className={buttonVariants({
                          variant: "secondary",
                          size: "lg",
                        })}
                      >
                        <Ripple />
                        <Icon icon={PencilEdit02Icon} size={18} />
                        {t("edit")}
                      </Link>
                      {p.status === "approved" && (
                        <Button
                          variant="secondary"
                          size="lg"
                          onClick={() => merge()}
                        >
                          <Icon icon={GitMergeIcon} size={18} />
                          {t("mergeInto")}
                        </Button>
                      )}
                      {(p.status === "approved" || p.status === "hidden") && (
                        <Button
                          variant="secondary"
                          size="lg"
                          onClick={() =>
                            decide(p.status === "hidden" ? "unhide" : "hide")
                          }
                          className={cn(p.status === "approved" && "text-link")}
                        >
                          <Icon
                            icon={
                              p.status === "hidden"
                                ? ViewIcon
                                : ViewOffSlashIcon
                            }
                            size={18}
                          />
                          {t(p.status === "hidden" ? "show" : "hide")}
                        </Button>
                      )}
                    </section>
                  )
                )}
                {p.reason && (
                  <section
                    aria-label={t("status.rejected")}
                    className={cn(PANEL, "p-4 md:p-5")}
                  >
                    <p className="text-link-hover flex items-start gap-2 text-[13px] leading-normal">
                      <Icon
                        icon={Alert02Icon}
                        size={16}
                        className="mt-0.5 shrink-0"
                      />
                      <span>{t("rejectedBecause", { reason: p.reason })}</span>
                    </p>
                  </section>
                )}
              </aside>
            </div>
            {pending && (
              <div
                data-action-bar
                className="bg-background border-border fixed inset-x-0 bottom-0 z-30 flex gap-2.5 border-t px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] md:hidden [&>*]:flex-1"
              >
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={() => setDialog("reject")}
                  className="text-link"
                >
                  {t("rejectAction")}
                </Button>
                <Button size="lg" onClick={() => decide("approve")}>
                  {t("approve")}
                </Button>
              </div>
            )}
            {confirmDialog}
            <RejectDialog
              id={id}
              open={dialog === "reject"}
              onClose={() => setDialog(undefined)}
            />
            <MergeDialog
              id={dialog === "merge" ? id : null}
              into={into}
              onClose={() => setDialog(undefined)}
              onMerged={() => router.push(ADMIN_NAV.products.href)}
            />
          </>
        )}
      </Swap>
    </PanelPage>
  );
}

function Panel({
  title,
  sub,
  children,
  className,
}: {
  title: string;
  sub?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section aria-label={title} className={cn(PANEL, className)}>
      <div className={cn(HEAD, sub && "md:py-3")}>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className={H2}>{title}</h2>
          {sub && (
            <span className="text-muted-foreground text-[13px]">{sub}</span>
          )}
        </div>
      </div>
      {children}
    </section>
  );
}

function Head({ product: p }: { product: AdminProduct }) {
  const t = useT("admin.products");
  const locale = useLocale() as Locale;
  const { variants, price, stock } = p.offers;
  return (
    <section
      aria-label={t("product")}
      className={cn(PANEL, "max-md:border-t-0")}
    >
      <div className="flex flex-col gap-4 p-4 md:flex-row md:items-center md:p-5">
        <div className="flex gap-2">
          {p.images.slice(0, 3).map((src, i) => (
            <span key={src} className="relative block shrink-0">
              <Thumb
                src={src}
                size="lg"
                className={cn(i === 0 && "border-foreground/20")}
              />
              {i === 0 && (
                <em className="bg-foreground text-background pill-center absolute start-1.5 bottom-1.5 h-5 rounded-md px-1.5 text-[11px] font-semibold not-italic">
                  {t("cover")}
                </em>
              )}
            </span>
          ))}
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <b className="font-display text-lg leading-snug font-bold">
            {p.title}
          </b>
          <span className="text-muted-foreground text-[13px]">
            {[p.brand, p.category.join(" › ")].filter(Boolean).join(" · ")}
          </span>
          <small className="text-badge-text text-[13px]">
            {[
              price !== null &&
                t("from", { price: formatMoney(price, locale) }),
              t("inStock", { count: stock }),
              t("variantCount", { count: variants }),
            ]
              .filter(Boolean)
              .join(" · ")}
          </small>
        </div>
      </div>
    </section>
  );
}

function Specs({ product: p }: { product: AdminProduct }) {
  const t = useT("admin.products");
  if (!p.specs.length) return null;
  return (
    <Panel title={t("specs")}>
      <dl className="flex flex-col px-4 pb-2 md:px-5 md:py-2">
        {p.specs.map((spec) => (
          <div
            key={spec.key}
            className="border-muted flex items-center justify-between gap-4 border-t py-3 text-sm first:border-t-0"
          >
            <dt className="text-muted-foreground">{spec.name}</dt>
            <dd
              className={cn(
                "text-end font-semibold",
                spec.type === "missing" && "text-faint",
              )}
            >
              {spec.type === "missing" ? "—" : <SpecValue spec={spec} />}
            </dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

function ColorsAndText({ product: p }: { product: AdminProduct }) {
  const t = useT("admin.products");
  const confirms = useProductConfirms(p.id, p.title);
  const [confirmDialog, confirm] = useConfirm();
  const decideColor = (value: string, label: string, approve: boolean) =>
    confirm(confirms.color(value, label, approve));
  // On a waiting product its colors are part of it; on a live one each new
  // color is decided by itself (PRD §4.2).
  const own = p.status === "approved";
  return (
    <Panel title={t(p.colors.length ? "colorsAndText" : "description")}>
      {confirmDialog}
      <div className="flex flex-col gap-4 px-4 pb-4 md:p-5">
        {p.colors.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {p.colors.map((c) => (
              <li
                key={c.value}
                className="border-badge-border pill-center h-8 gap-2 rounded-full border px-3 text-[13px] font-medium"
              >
                {c.image && (
                  // eslint-disable-next-line @next/next/no-img-element -- a seller's upload
                  <img
                    src={c.image}
                    alt=""
                    className="-ms-1.5 size-6 shrink-0 object-contain"
                  />
                )}
                <span
                  aria-hidden
                  className="border-border size-3.5 rounded-full border"
                  style={{ background: c.hex ?? undefined }}
                />
                {c.label}
              </li>
            ))}
          </ul>
        )}
        {own &&
          p.colors
            .filter((c) => c.status === "pending")
            .map((c) => (
              <div
                key={c.value}
                className="bg-muted flex items-center gap-3 rounded-xl px-3 py-2.5 max-md:flex-col max-md:items-stretch"
              >
                <span className="flex min-w-0 flex-1 items-center gap-2 text-[13px]">
                  {c.image && (
                    // eslint-disable-next-line @next/next/no-img-element -- a seller's upload
                    <img
                      src={c.image}
                      alt=""
                      className="size-10 shrink-0 object-contain"
                    />
                  )}
                  <span
                    aria-hidden
                    className="border-border size-4 shrink-0 rounded-full border"
                    style={{ background: c.hex ?? undefined }}
                  />
                  <span className="min-w-0">
                    <b className="font-semibold">{c.label}</b>{" "}
                    <span className="text-muted-foreground">
                      {t("colorBy", { store: c.store ?? "" })}
                    </span>
                  </span>
                </span>
                <span className="flex gap-2 [&>*]:max-md:flex-1">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => decideColor(c.value, c.label, false)}
                    className="text-link"
                  >
                    {t("rejectAction")}
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => decideColor(c.value, c.label, true)}
                  >
                    {t("approve")}
                  </Button>
                </span>
              </div>
            ))}
        <div className="text-badge-text flex flex-col gap-3 text-sm leading-relaxed">
          <RichText text={p.description} />
        </div>
        <ul aria-label={t("languages")} className="flex flex-wrap gap-2">
          {routing.locales.map((l) => {
            const ok = p.languages.includes(l);
            return (
              <li
                key={l}
                lang={l}
                className={cn(
                  "pill-center h-7 gap-1.5 rounded-full px-2.5 text-xs font-medium",
                  ok
                    ? "bg-muted text-foreground"
                    : "text-faint border-badge-border border",
                )}
              >
                {ok && <Icon icon={Tick02Icon} size={14} />}
                {LANGUAGES[l].name}
              </li>
            );
          })}
        </ul>
      </div>
    </Panel>
  );
}

function Duplicates({
  product: p,
  onMerge,
}: {
  product: AdminProduct;
  onMerge: (into: string) => void;
}) {
  const t = useT("admin.products");
  const locale = useLocale() as Locale;
  return (
    <Panel title={t("dupTitle")} sub={t("dupSub")}>
      {p.duplicates.length === 0 ? (
        <div className="flex flex-col items-center gap-1 px-4 py-6 text-center">
          <b className="text-sm font-semibold">{t("noDup")}</b>
          <p className="text-muted-foreground text-[13px]">{t("noDupText")}</p>
        </div>
      ) : (
        <ul className="flex flex-col">
          {p.duplicates.map((d) => (
            <li
              key={d.id}
              className="border-muted flex items-center gap-3 border-t px-4 py-3 first:border-t-0 md:px-5"
            >
              <Thumb src={d.image} size="xs" />
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <b className="line-clamp-2 text-[13px] leading-snug font-semibold">
                  {d.title}
                </b>
                <small className="text-muted-foreground flex min-w-0 items-center gap-2 text-xs whitespace-nowrap [&>span:last-child]:truncate">
                  <StatusBadge
                    tone={d.match >= LIKELY ? "danger" : "off"}
                    size="sm"
                  >
                    {t("match", { pct: formatNumber(d.match, locale) })}
                  </StatusBadge>
                  <span>{t("sellers", { count: d.sellerCount })}</span>
                </small>
              </span>
              {d.match >= LIKELY && p.status !== "merged" && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onMerge(d.id)}
                >
                  <Icon icon={GitMergeIcon} size={16} />
                  {t("mergeShort")}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function ProductSkeleton() {
  return (
    <div
      aria-hidden
      className="flex flex-col max-md:mt-3.5 md:mt-5 md:grid md:grid-cols-[minmax(0,1fr)_340px] md:items-start md:gap-5"
    >
      <div className="flex flex-col md:gap-5">
        <div
          className={cn(
            PANEL,
            "flex gap-4 p-4 max-md:flex-col max-md:border-t-0 md:p-5",
          )}
        >
          <div className="flex gap-2">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="size-24 rounded-xl" />
            ))}
          </div>
          <div className="flex flex-1 flex-col justify-center gap-2">
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-3.5 w-1/3" />
          </div>
        </div>
        <div className={cn(PANEL, "flex flex-col gap-3 p-4 md:p-5")}>
          <Skeleton className="h-5 w-24" />
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex justify-between">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-4 w-20" />
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-col md:gap-4">
        <div className={cn(PANEL, "flex flex-col gap-3 p-4 md:p-5")}>
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-12 rounded-xl" />
          <Skeleton className="h-12 rounded-xl" />
        </div>
        <div className={cn(PANEL, "flex flex-col gap-2.5 p-4 md:p-5")}>
          <Skeleton className="h-11 rounded-xl" />
          <Skeleton className="h-11 rounded-xl" />
        </div>
      </div>
    </div>
  );
}
