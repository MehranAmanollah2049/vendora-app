"use client";

import {
  Add01Icon,
  ArrowLeft01Icon,
  InformationCircleIcon,
  PackageIcon,
  PencilEdit02Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import Image from "next/image";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { Collapse } from "~/components/collapse";
import { EmptyState } from "~/components/empty-state";
import { FieldError } from "~/components/field-error";
import { LoadingText } from "~/components/loading-text";
import { ResponsiveSelect } from "~/components/responsive-select";
import { Swap } from "~/components/swap";
import { ADMIN_NAV, SELL_PAGES } from "~/config/nav";
import { Link, useRouter } from "~/i18n/navigation";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { ApiError } from "~/lib/api-client";
import { formatDayMonth } from "~/lib/dates";
import { formatMoney, isMoneyText, parseMoney } from "~/lib/money";
import { formatNumber, toAsciiDigits } from "~/lib/numbers";
import { cn } from "~/lib/utils";
import { useErrorText } from "~/modules/auth/use-error-text";
import { useCreateOffers, useSellProduct } from "~/modules/seller/queries";
import { useSellerScope } from "~/modules/seller/scope";
import type {
  NewOffer,
  SellProduct,
  SellVariant,
} from "~/modules/seller/types";
import { Button, buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Input } from "~/ui/input";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import { TOAST_MS } from "~/ui/sonner";
import { Tooltip, TooltipContent, TooltipTrigger } from "~/ui/tooltip";

import { SuggestDialog } from "./suggest-dialog";
import { PanelPage } from "~/widgets/account-shell/panel-page";

import { AddVariantDialog } from "./add-variant-dialog";
import { DAY, SALE_DAYS, type Form } from "./offer-form";
import { PANEL, TILE } from "./sell-search-view";

const HEAD =
  "md:border-border flex flex-col gap-[3px] px-4 pt-4 pb-3 md:border-b md:px-5 md:py-4";
export const WARRANTY = [0, 6, 12, 24];
export const SHIPS_IN = [1, 2, 3, 5];
const BLANK: Form = {
  price: "",
  sale: "",
  saleDays: "7",
  stock: "",
  warranty: "12",
  ships: "2",
  note: "",
};

/** What's wrong with a form, as message keys. */
export function problems(f: Form) {
  const price = parseMoney(f.price);
  const sale = parseMoney(f.sale);
  return {
    price: !price ? ("enterPrice" as const) : undefined,
    sale:
      f.sale !== "" && !(sale && price && sale < price)
        ? ("lowerThanPrice" as const)
        : undefined,
    stock: !/^\d+$/.test(toAsciiDigits(f.stock.trim()))
      ? ("wholeNumber" as const)
      : undefined,
  };
}

function toOffer(variantId: string, f: Form, now: number): NewOffer {
  const sale = f.sale === "" ? null : parseMoney(f.sale);
  return {
    variantId,
    price: parseMoney(f.price)!,
    ...(sale && {
      salePrice: sale,
      saleEndsAt: new Date(now + Number(f.saleDays) * DAY).toISOString(),
    }),
    stock: Number(toAsciiDigits(f.stock.trim())),
    warrantyMonths: Number(f.warranty),
    shipsInDays: Number(f.ships),
    ...(f.note.trim() && { note: f.note.trim() }),
  };
}

/**
 * Selling a catalog product (PRD §4.1, §12.7, boards `SellerProduct`,
 * `MobileSellerSell`): the product (its title, photos and specs are not the
 * seller's to change), the variants with what the store already sells, an
 * offer form for each ticked one, and Publish: in the title row on desktop,
 * in a fixed bottom bar on phones. "Add a color" adds what's missing.
 */
export function SellProductView({ id }: { id: string }) {
  const t = useT("seller.sell");
  const pages = SELL_PAGES[useSellerScope()];
  const errorText = useErrorText();
  const { data: product, error } = useSellProduct(id);
  const create = useCreateOffers();
  const router = useRouter();
  const [picked, setPicked] = useState<string[]>([]);
  const [forms, setForms] = useState<Record<string, Form>>({});
  const [tried, setTried] = useState(false);
  const [adding, setAdding] = useState(false);

  const colorsOnly =
    product?.axes.length === 1 && product.axes[0]!.type === "color";
  const fresh = (product?.variants ?? []).filter(
    (v) => !v.offer && picked.includes(v.id),
  );
  const formOf = (v: SellVariant) => forms[v.id] ?? BLANK;
  const label = fresh.length
    ? t("publishCount", { count: fresh.length })
    : colorsOnly
      ? t("pickColor")
      : t("pickVariant");

  const publish = () => {
    if (!fresh.length || create.isPending) return;
    if (fresh.some((v) => Object.values(problems(formOf(v))).some(Boolean))) {
      setTried(true);
      toast.error(t("fixFields"), { duration: TOAST_MS.error });
      return;
    }
    const now = Date.now();
    create.mutate(
      fresh.map((v) => toOffer(v.id, formOf(v), now)),
      {
        onSuccess: () => {
          const inReview = fresh.some((v) => v.pending);
          toast.success(
            inReview
              ? t("publishedReview")
              : t("published", { count: fresh.length }),
          );
          router.push(pages.offers);
        },
        onError: (e) => toast.error(errorText(e), { duration: TOAST_MS.error }),
      },
    );
  };

  if (error instanceof ApiError && error.status === 404) {
    return (
      <PanelPage title={t("title")} back={pages.sell}>
        <EmptyState
          icon={PackageIcon}
          title={t("notFound")}
          description={t("notFoundText")}
          className="m-auto"
          action={
            <Link
              href={pages.sell}
              className={buttonVariants({ variant: "primary" })}
            >
              {t("back")}
            </Link>
          }
        />
      </PanelPage>
    );
  }

  const publishButton = (
    <PublishButton
      disabled={!fresh.length}
      loading={create.isPending}
      onClick={publish}
      why={colorsOnly ? t("pickColorFirst") : t("pickVariantFirst")}
    />
  );

  return (
    <PanelPage
      title={t("title")}
      back={pages.sell}
      heading={
        <div className="flex min-h-11 items-center justify-between gap-4 max-md:hidden">
          <Link
            href={pages.sell}
            className="group/back text-link flex items-center gap-1 text-sm font-medium"
          >
            <Icon
              icon={ArrowLeft01Icon}
              size={16}
              flip
              className="transition-transform duration-300 group-hover/back:-translate-x-[3px] rtl:group-hover/back:translate-x-[3px]"
            />
            {t("back")}
          </Link>
          <span className="flex items-center gap-3.5">
            <span className="text-muted-foreground text-[13px]">{label}</span>
            {publishButton}
          </span>
        </div>
      }
    >
      <div className="flex flex-col md:mt-5 md:gap-5">
        <Head product={product} />

        <section aria-labelledby="sell-variants" className={PANEL}>
          <div className={HEAD}>
            <h2 id="sell-variants" className="text-[17px] font-bold">
              <LoadingText
                text={product && (colorsOnly ? t("colors") : t("variants"))}
                className="w-20"
              />
            </h2>
            <span className="text-muted-foreground text-[13px]">
              <LoadingText
                text={
                  product && (colorsOnly ? t("colorsHint") : t("variantsHint"))
                }
                className="w-72"
              />
            </span>
          </div>
          <Swap id={product ? "ready" : "loading"}>
            {product ? (
              <Variants
                product={product}
                picked={picked}
                onToggle={(v) =>
                  setPicked((all) =>
                    all.includes(v) ? all.filter((x) => x !== v) : [...all, v],
                  )
                }
                onAdd={() => setAdding(true)}
                colorsOnly={colorsOnly}
              />
            ) : (
              <VariantsSkeleton />
            )}
          </Swap>
        </section>

        {(product?.variants ?? []).map((v) => (
          <Collapse key={v.id} show={fresh.includes(v)}>
            <OfferForm
              variant={v}
              form={formOf(v)}
              tried={tried}
              onChange={(f) => setForms((all) => ({ ...all, [v.id]: f }))}
            />
          </Collapse>
        ))}
      </div>

      <div
        data-action-bar
        className="bg-background border-border fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-4 border-t px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_-12px_rgb(15_16_18/.12)] md:hidden"
      >
        <span className="text-muted-foreground min-w-0 truncate text-[13px]">
          {label}
        </span>
        {publishButton}
      </div>

      {product && (
        <AddVariantDialog
          product={product}
          open={adding}
          onOpenChange={setAdding}
          colorsOnly={colorsOnly}
          onAdded={(variantId) => setPicked((all) => [...all, variantId])}
        />
      )}
    </PanelPage>
  );
}

/** "Silver · 16 GB · 1 TB" with each part isolated, so RTL keeps its order. */
export function VariantName({ label }: { label: string }) {
  const parts = label.split(" · ");
  return parts.map((part, i) => (
    <span key={i}>
      <bdi>{part}</bdi>
      {i < parts.length - 1 && " · "}
    </span>
  ));
}

function PublishButton({
  disabled,
  loading,
  onClick,
  why,
}: {
  disabled: boolean;
  loading: boolean;
  onClick: () => void;
  why: string;
}) {
  const t = useT("seller.sell");
  const button = (
    <Button disabled={disabled} loading={loading} onClick={onClick}>
      {t("publish")}
    </Button>
  );
  if (!disabled) return button;
  return (
    <Tooltip>
      <TooltipTrigger render={button} />
      <TooltipContent>{why}</TooltipContent>
    </Tooltip>
  );
}

function Head({ product }: { product: SellProduct | undefined }) {
  const t = useT("seller.sell");
  const vendora = useSellerScope() === "vendora";
  const locale = useLocale() as Locale;
  const sellers = product && t("sellers", { count: product.sellerCount });
  return (
    <section
      aria-label={t("product")}
      className={cn(PANEL, "max-md:border-t-0")}
    >
      <div className="flex items-center gap-3.5 px-4 pt-4 max-md:flex-wrap md:px-5 md:pt-5">
        <span className={TILE}>
          {product?.image ? (
            <Image
              src={product.image}
              alt=""
              fill
              sizes="56px"
              draggable={false}
              className="object-contain p-1"
            />
          ) : (
            !product && <Skeleton className="size-full rounded-none" />
          )}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
          <span className="line-clamp-2 text-[15px] leading-snug font-semibold">
            <LoadingText text={product?.title} className="w-60" />
          </span>
          <span className="text-muted-foreground truncate text-[13px]">
            <LoadingText
              text={
                product &&
                [product.brand, product.category].filter(Boolean).join(" · ")
              }
              className="w-36"
            />
          </span>
          <span className="text-muted-foreground truncate text-[13px]">
            <LoadingText
              text={
                product &&
                (product.fromPrice === null
                  ? sellers
                  : `${sellers} · ${t("from", { price: formatMoney(product.fromPrice, locale) })}`)
              }
              className="w-40"
            />
          </span>
        </span>
        {vendora ? (
          <EditButton product={product} />
        ) : (
          <SuggestButton product={product} />
        )}
      </div>
      <p className="text-muted-foreground flex items-start gap-2 px-4 pt-3.5 pb-4 text-[13px] leading-5 md:px-5 md:pb-[18px]">
        <Icon
          icon={InformationCircleIcon}
          size={15}
          className="text-faint mt-0.5 shrink-0"
        />
        {t(vendora ? "lockedVendora" : "locked")}
      </p>
    </section>
  );
}

/** Vendora's own: admins edit the product itself (10C), no suggestion. */
function EditButton({ product }: { product: SellProduct | undefined }) {
  const t = useT("seller.sell");
  if (!product) {
    return <Skeleton className="h-9 w-36 rounded-[10px] max-md:w-full" />;
  }
  return (
    <Link
      href={`${ADMIN_NAV.products.href}/${product.id}/edit`}
      className={cn(
        buttonVariants({ variant: "secondary", size: "sm" }),
        "shrink-0 max-md:w-full",
      )}
    >
      <Ripple />
      <Icon icon={PencilEdit02Icon} size={16} />
      {t("editProduct")}
    </Link>
  );
}

/** "Suggest an edit": for a store with an active offer on it (PRD §4.1.2). */
function SuggestButton({ product }: { product: SellProduct | undefined }) {
  const t = useT("seller.sell");
  const [open, setOpen] = useState(false);
  if (!product) {
    return <Skeleton className="h-9 w-36 rounded-[10px] max-md:w-full" />;
  }
  const selling = product.variants.some((v) => v.offer?.status === "active");
  const button = (
    <Button
      variant="secondary"
      size="sm"
      disabled={!selling}
      onClick={() => setOpen(true)}
      className="shrink-0 max-md:w-full"
    >
      <Icon icon={PencilEdit02Icon} size={16} />
      {t("suggest")}
    </Button>
  );
  return (
    <>
      {selling ? (
        button
      ) : (
        <Tooltip>
          <TooltipTrigger render={button} />
          <TooltipContent>{t("suggestFirst")}</TooltipContent>
        </Tooltip>
      )}
      <SuggestDialog
        product={product}
        open={open}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

function Variants({
  product,
  picked,
  onToggle,
  onAdd,
  colorsOnly,
}: {
  product: SellProduct;
  picked: string[];
  onToggle: (id: string) => void;
  onAdd: () => void;
  colorsOnly: boolean;
}) {
  const t = useT("seller.sell");
  const locale = useLocale() as Locale;
  const canAdd = product.axes.length > 0;
  return (
    <div className="flex flex-col">
      <ul className="flex flex-col px-4 pb-2 md:px-5">
        {product.variants.map((v) => {
          const name = v.label ? (
            <VariantName label={v.label} />
          ) : (
            t("standard")
          );
          const line = v.offer
            ? t("youSell", {
                price: formatMoney(v.offer.price, locale),
                count: v.offer.stock,
              })
            : v.pending
              ? t("newColor")
              : t("notSold");
          const dot = v.hex && (
            <span
              aria-hidden
              className="size-[18px] shrink-0 rounded-full shadow-[inset_0_0_0_1px_rgb(15_16_18/.12)]"
              style={{ background: v.hex }}
            />
          );
          const text = (
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-sm font-semibold">{name}</span>
              <span className="text-muted-foreground text-[13px]">{line}</span>
            </span>
          );
          return (
            <li key={v.id} className="border-muted not-first:border-t">
              {v.offer ? (
                <div className="flex items-center gap-3 py-3">
                  <span className="bg-ok/10 text-ok grid size-[18px] shrink-0 place-items-center rounded-[5px]">
                    <Icon icon={Tick02Icon} size={14} />
                  </span>
                  {dot}
                  {text}
                </div>
              ) : (
                <label className="flex cursor-pointer items-center gap-3 py-3">
                  <input
                    type="checkbox"
                    checked={picked.includes(v.id)}
                    onChange={() => onToggle(v.id)}
                    className="accent-foreground size-[18px] shrink-0"
                  />
                  {dot}
                  {text}
                </label>
              )}
            </li>
          );
        })}
      </ul>
      {canAdd && (
        <div className="bg-muted mx-4 mb-4 flex flex-wrap items-center justify-between gap-2.5 rounded-xl px-3.5 py-3 md:mx-5 md:mb-5">
          <span className="flex flex-col gap-0.5">
            <span className="text-sm font-semibold">
              {colorsOnly ? t("missingColor") : t("missingVariant")}
            </span>
            <span className="text-muted-foreground text-[13px]">
              {colorsOnly ? t("missingColorText") : t("missingVariantText")}
            </span>
          </span>
          <Button
            variant="secondary"
            size="sm"
            icon={<Icon icon={Add01Icon} size={16} />}
            onClick={onAdd}
          >
            {colorsOnly ? t("addColor") : t("addVariant")}
          </Button>
        </div>
      )}
    </div>
  );
}

function VariantsSkeleton() {
  return (
    <div className="flex flex-col px-4 pb-4 md:px-5" aria-hidden>
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="border-muted flex items-center gap-3 py-3 not-first:border-t"
        >
          <Skeleton className="size-[18px] rounded-[5px]" />
          <Skeleton className="size-[18px] rounded-full" />
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-3 w-40" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function Field({
  id,
  label,
  optional,
  error,
  className,
  children,
}: {
  id: string;
  label: string;
  optional?: boolean;
  error?: string;
  className?: string;
  children: ReactNode;
}) {
  const t = useT("seller.sell");
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
        {optional && (
          <span className="text-muted-foreground ms-1 text-[13px] font-normal">
            {t("optional")}
          </span>
        )}
      </label>
      {children}
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}

/** A money field: `$`, then the amount; takes any digit set. */
export function MoneyInput({
  id,
  value,
  bad,
  onChange,
  end,
}: {
  id: string;
  value: string;
  bad: boolean;
  onChange: (value: string) => void;
  /** After the amount, inside the field ("All"). */
  end?: ReactNode;
}) {
  const locale = useLocale() as Locale;
  return (
    <span
      className={cn(
        "bg-input focus-within:border-foreground focus-within:bg-background flex h-11 items-center gap-1.5 rounded-lg border border-transparent px-3.5 transition-[background-color,border-color] duration-200",
        bad && "border-brand focus-within:border-brand",
      )}
    >
      <span
        aria-hidden
        className="font-price text-faint text-[15px] font-semibold"
      >
        $
      </span>
      <input
        id={id}
        inputMode="decimal"
        autoComplete="off"
        value={value}
        placeholder={formatNumber(0, locale, { minimumFractionDigits: 2 })}
        aria-invalid={bad}
        aria-describedby={bad ? `${id}-error` : undefined}
        onChange={(e) =>
          isMoneyText(e.target.value) && onChange(e.target.value)
        }
        className="font-price placeholder:text-faint min-w-0 flex-1 bg-transparent text-base font-semibold outline-none sm:text-sm"
      />
      {end}
    </span>
  );
}

function OfferForm({
  variant,
  form,
  tried,
  onChange,
}: {
  variant: SellVariant;
  form: Form;
  tried: boolean;
  onChange: (form: Form) => void;
}) {
  const t = useT("seller.sell");
  const locale = useLocale() as Locale;
  const bad: Partial<ReturnType<typeof problems>> = tried ? problems(form) : {};
  const set = (key: keyof Form) => (value: string) =>
    onChange({ ...form, [key]: value });
  const id = (key: string) => `${key}-${variant.id}`;
  const name = variant.label || t("standard");
  // The sale ends this many days from when the form opened.
  const [now] = useState(Date.now);

  return (
    <section aria-labelledby={id("offer")} className={PANEL}>
      <div className="md:border-border flex items-center gap-2.5 px-4 pt-4 pb-1 md:border-b md:px-5 md:py-4">
        {variant.hex && (
          <span
            aria-hidden
            className="size-[18px] shrink-0 rounded-full shadow-[inset_0_0_0_1px_rgb(15_16_18/.12)]"
            style={{ background: variant.hex }}
          />
        )}
        <h2 id={id("offer")} className="text-[17px] font-bold">
          {t.rich("offerFor", {
            v: () =>
              variant.label ? <VariantName label={variant.label} /> : name,
          })}
        </h2>
      </div>
      <div className="grid grid-cols-1 gap-4 px-4 pt-3 pb-5 md:grid-cols-3 md:px-5 md:pt-5">
        <Field
          id={id("price")}
          label={t("price")}
          error={bad.price && t(bad.price)}
        >
          <MoneyInput
            id={id("price")}
            value={form.price}
            bad={!!bad.price}
            onChange={set("price")}
          />
        </Field>
        <Field
          id={id("sale")}
          label={t("salePrice")}
          optional
          error={bad.sale && t(bad.sale)}
        >
          <MoneyInput
            id={id("sale")}
            value={form.sale}
            bad={!!bad.sale}
            onChange={set("sale")}
          />
        </Field>
        <Field id={id("ends")} label={t("saleEnds")}>
          <ResponsiveSelect
            label={t("saleEnds")}
            value={form.saleDays}
            onValueChange={set("saleDays")}
            options={SALE_DAYS.map((days) => ({
              value: String(days),
              label: formatDayMonth(
                new Date(now + days * DAY).toISOString(),
                locale,
              ),
            }))}
          />
        </Field>
        <Field
          id={id("stock")}
          label={t("stock")}
          error={bad.stock && t(bad.stock)}
        >
          <Input
            id={id("stock")}
            inputMode="numeric"
            autoComplete="off"
            value={form.stock}
            placeholder={formatNumber(0, locale)}
            aria-invalid={!!bad.stock}
            aria-describedby={bad.stock ? `${id("stock")}-error` : undefined}
            onChange={(e) => set("stock")(e.target.value)}
          />
        </Field>
        <Field id={id("warranty")} label={t("warranty")}>
          <ResponsiveSelect
            label={t("warranty")}
            value={form.warranty}
            onValueChange={set("warranty")}
            options={WARRANTY.map((months) => ({
              value: String(months),
              label: months ? t("months", { count: months }) : t("noWarranty"),
            }))}
          />
        </Field>
        <Field id={id("ships")} label={t("shipsIn")}>
          <ResponsiveSelect
            label={t("shipsIn")}
            value={form.ships}
            onValueChange={set("ships")}
            options={SHIPS_IN.map((days) => ({
              value: String(days),
              label: t("days", { count: days }),
            }))}
          />
        </Field>
        <Field
          id={id("note")}
          label={t("note")}
          optional
          className="md:col-span-3"
        >
          <Input
            id={id("note")}
            value={form.note}
            maxLength={200}
            placeholder={t("notePlaceholder")}
            onChange={(e) => set("note")(e.target.value)}
          />
        </Field>
      </div>
    </section>
  );
}
