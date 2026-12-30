"use client";

import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  CheckmarkBadge01Icon,
  DashboardSquare01Icon,
  DeliveryTruck01Icon,
  DiscountIcon,
  DollarCircleIcon,
  Money03Icon,
  StarIcon,
  Store01Icon,
} from "@hugeicons/core-free-icons";
import type { ReactNode } from "react";

import {
  CheckRow,
  OptionChip,
  RangeFields,
  RowCount,
  SwitchRow,
} from "~/components/filter-controls";
import { Swap } from "~/components/swap";
import { useT } from "~/i18n/use-t";
import { parseMoney } from "~/lib/money";
import { toAsciiDigits } from "~/lib/numbers";
import { cn } from "~/lib/utils";
import { CategoryIcon } from "~/modules/categories/components/category-icon";
import {
  chosenRange,
  chosenValues,
  withAttrs,
} from "~/modules/products/attributes";
import {
  DISCOUNT_STEPS,
  RATING_STEPS,
  type Filters,
} from "~/modules/products/params";
import type { AttributeFacet, Facets } from "~/modules/products/types";
import { Icon, type IconSvgElement } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";

import { attributeIcon } from "./filter-icons";
import {
  FilterSections,
  Rows,
  SearchList,
  Steps,
  toggled,
  type Section,
} from "./filter-parts";
import { priceBounds, useFilterText } from "./use-filter-text";

export type FilterProps = {
  facets: Facets;
  filters: Filters;
  onChange: (change: Partial<Filters>) => void;
  /** The pointer is on a choice: it may be next. */
  onAim: (change: Partial<Filters>) => void;
};

/** How many brands show before "Show all". */
const FEW_BRANDS = 6;
/** How many attribute sections start open (PRD §4.17). */
const OPEN_ATTRIBUTES = 3;

const parseNumber = (text: string) => {
  const n = Number(toAsciiDigits(text).replace(/[,\s]/g, "") || NaN);
  return Number.isNaN(n) || n < 0 ? null : n;
};

/** Every filter section, in the order of PRD §4.17: the same in the desktop
 * sidebar and the phone sheet. */
export function FilterPanel({ facets, filters, onChange, onAim }: FilterProps) {
  const t = useT("filters");
  const text = useFilterText();
  const price = facets.price && priceBounds(facets.price);
  const flags = [
    ["in_stock", t("inStock"), facets.inStock],
    ["ships_within", t("shipsWithin"), facets.shipsWithin],
    ["warranty", t("warranty"), facets.warranty],
  ] as const;

  const section = (
    key: string,
    title: string,
    icon: IconSvgElement,
    count: number,
    open: boolean,
    children: ReactNode,
  ): Section => ({ key, title, icon, count, open, children });

  const sections = [
    section(
      "category",
      t("category"),
      DashboardSquare01Icon,
      filters.category ? 1 : 0,
      true,
      <CategoryLevel
        level={facets.category}
        selected={filters.category}
        onSelect={(category) => onChange({ category })}
        onAim={(category) => onAim({ category })}
      />,
    ),
    facets.brands.length > 0 &&
      section(
        "brand",
        t("brand"),
        CheckmarkBadge01Icon,
        filters.brand.length,
        true,
        <SearchList
          items={facets.brands}
          few={FEW_BRANDS}
          meaning="brands"
          text={{
            search: t("searchBrands", { count: facets.brands.length }),
            showAll: t("showAllBrands", { count: facets.brands.length }),
            none: t("noBrand"),
          }}
          chosen={filters.brand}
          onChange={(brand) => onChange({ brand })}
        />,
      ),
    price &&
      section(
        "price",
        t("price"),
        Money03Icon,
        filters.price_min === null && filters.price_max === null ? 0 : 1,
        true,
        <RangeFields
          label={t("price")}
          icon={DollarCircleIcon}
          {...price}
          step={100}
          from={filters.price_min}
          to={filters.price_max}
          format={(cents) => text.number(cents / 100)}
          parse={parseMoney}
          onChange={({ from, to }) =>
            onChange({ price_min: from, price_max: to })
          }
        />,
      ),
    ...facets.attributes.map((facet, i) =>
      section(
        `attr.${facet.key}`,
        facet.name,
        attributeIcon(facet.key),
        countChosen(facet, filters.attrs),
        i < OPEN_ATTRIBUTES,
        <AttributeFilter
          facet={facet}
          attrs={filters.attrs}
          onChange={(attrs) => onChange({ attrs })}
        />,
      ),
    ),
    section(
      "rating",
      t("rating"),
      StarIcon,
      filters.rating ? 1 : 0,
      false,
      <Steps
        label={t("rating")}
        steps={RATING_STEPS}
        counts={facets.rating}
        value={filters.rating}
        nameOf={(step) => t("starsUp", { count: step })}
        onChange={(rating) => onChange({ rating })}
      >
        {(step) => (
          <>
            <span className="flex gap-px">
              {Array.from({ length: 5 }, (_, i) => (
                <Icon
                  key={i}
                  icon={StarIcon}
                  size={14}
                  className={
                    i < step
                      ? "text-star [&_path]:fill-current"
                      : "text-faint/50"
                  }
                />
              ))}
            </span>
            {t("andUp")}
          </>
        )}
      </Steps>,
    ),
    section(
      "discount",
      t("discount"),
      DiscountIcon,
      filters.discount_min ? 1 : 0,
      false,
      <Steps
        label={t("discount")}
        steps={DISCOUNT_STEPS}
        counts={facets.discount}
        value={filters.discount_min}
        nameOf={text.discount}
        onChange={(discount_min) => onChange({ discount_min })}
      >
        {text.discount}
      </Steps>,
    ),
    facets.sellers.length > 0 &&
      section(
        "seller",
        t("seller"),
        Store01Icon,
        filters.seller.length,
        false,
        <Rows>
          {facets.sellers.map(({ slug, name, isPlatform, count }) => (
            <CheckRow
              key={slug}
              label={name}
              badge={isPlatform ? t("official") : undefined}
              count={count}
              checked={filters.seller.includes(slug)}
              onChange={(on) =>
                onChange({ seller: toggled(filters.seller, slug, on) })
              }
            />
          ))}
        </Rows>,
      ),
    section(
      "delivery",
      t("delivery"),
      DeliveryTruck01Icon,
      flags.filter(([key]) => filters[key]).length,
      true,
      <Rows>
        {flags.map(([key, label, count]) => (
          <SwitchRow
            key={key}
            label={label}
            count={count}
            checked={filters[key]}
            onChange={(on) => onChange({ [key]: on })}
          />
        ))}
      </Rows>,
    ),
  ].filter((section) => !!section);
  return <FilterSections sections={sections} unavailable={t("unavailable")} />;
}

/** Drill-down: the way back up, the level, and what is in it. */
function CategoryLevel({
  level: { path, options },
  selected,
  onSelect,
  onAim,
}: {
  level: Facets["category"];
  selected: string | null;
  onSelect: (slug: string | null) => void;
  onAim: (slug: string | null) => void;
}) {
  const t = useT("filters");
  const current = path.at(-1);
  const back = current
    ? [{ slug: null, name: t("allCategories") }, ...path.slice(0, -1)]
    : [];
  const row =
    "focus-visible:ring-ring relative flex w-full items-center rounded-md px-2 text-start text-sm transition-colors duration-200 outline-none focus-visible:ring-2";
  return (
    <div className="-mx-2">
      <Swap id={path.map((c) => c.slug).join("/")}>
        {back.map(({ slug, name }) => (
          <button
            key={slug ?? ""}
            type="button"
            onPointerEnter={() => onAim(slug)}
            onClick={() => onSelect(slug)}
            className={cn(
              row,
              "text-muted-foreground hover:bg-muted hover:text-foreground h-10 gap-1.5 md:h-8 md:text-[13px]",
            )}
          >
            <Ripple />
            <Icon icon={ArrowLeft01Icon} size={14} flip />
            <span className="truncate">{name}</span>
          </button>
        ))}
        {current && (
          // Also the way up from a leaf.
          <button
            type="button"
            aria-current={current.slug === selected || undefined}
            onPointerEnter={() => onAim(current.slug)}
            onClick={() => onSelect(current.slug)}
            className={cn(
              row,
              "h-11 gap-2 font-semibold md:h-9",
              current.slug === selected ? "cursor-default!" : "hover:bg-muted",
            )}
          >
            <span className="min-w-0 flex-1 truncate">{current.name}</span>
            <RowCount value={current.count} className="font-normal" />
          </button>
        )}
        {options.map(({ slug, name, icon, count, hasChildren }) => {
          const on = slug === selected;
          return (
            <button
              key={slug}
              type="button"
              aria-current={on || undefined}
              onPointerEnter={() => onAim(slug)}
              onClick={() => onSelect(slug)}
              className={cn(
                row,
                "min-h-11 gap-2.5 md:min-h-9",
                current && "ps-5",
                on ? "bg-brand-soft text-link font-semibold" : "hover:bg-muted",
              )}
            >
              <Ripple />
              {!current && (
                <CategoryIcon
                  name={icon}
                  size={18}
                  className="text-muted-foreground"
                />
              )}
              <span className="min-w-0 flex-1 py-2 leading-[18px]">{name}</span>
              <RowCount
                value={count}
                className={cn("font-normal", on && "text-link")}
              />
              {hasChildren && (
                <Icon
                  icon={ArrowRight01Icon}
                  size={14}
                  flip
                  className="text-faint"
                />
              )}
            </button>
          );
        })}
      </Swap>
    </div>
  );
}

function countChosen({ key, type }: AttributeFacet, attrs: Filters["attrs"]) {
  if (type !== "number") return chosenValues(attrs, key).length;
  const { from, to } = chosenRange(attrs, key);
  return from === null && to === null ? 0 : 1;
}

/** The control follows the attribute's type (PRD §4.17). */
function AttributeFilter({
  facet,
  attrs,
  onChange,
}: {
  facet: AttributeFacet;
  attrs: Filters["attrs"];
  onChange: (attrs: Filters["attrs"]) => void;
}) {
  const text = useFilterText();
  const { key, name } = facet;
  if (facet.type === "number") {
    const measure = text.measure(facet.unit);
    return (
      <RangeFields
        label={name}
        icon={attributeIcon(key)}
        unit={measure.unit}
        min={facet.min}
        max={facet.max}
        {...chosenRange(attrs, key)}
        format={measure.format}
        parse={(typed) => {
          const n = parseNumber(typed);
          return n === null ? null : measure.toStored(n);
        }}
        onChange={({ from, to }) =>
          onChange(
            withAttrs(attrs, {
              [`${key}_min`]: String(from ?? ""),
              [`${key}_max`]: String(to ?? ""),
            }),
          )
        }
      />
    );
  }
  if (facet.type === "boolean") {
    return (
      <SwitchRow
        label={name}
        count={facet.count}
        checked={attrs[key] === "1"}
        onChange={(on) => onChange(withAttrs(attrs, { [key]: on ? "1" : "" }))}
      />
    );
  }
  const chosen = chosenValues(attrs, key);
  const change = (value: string) => (on: boolean) =>
    onChange(withAttrs(attrs, { [key]: toggled(chosen, value, on).join() }));
  if (facet.type === "multiselect") {
    return (
      <Rows>
        {facet.options.map(({ value, label, count }) => (
          <CheckRow
            key={value}
            label={text.label(label)}
            count={count}
            checked={chosen.includes(value)}
            onChange={change(value)}
          />
        ))}
      </Rows>
    );
  }
  return (
    <div role="group" aria-label={name} className="flex flex-wrap gap-2">
      {facet.options.map(({ value, label, hex, count }) => (
        <OptionChip
          key={value}
          label={text.label(label)}
          hex={hex}
          count={count}
          on={chosen.includes(value)}
          onChange={change(value)}
        />
      ))}
    </div>
  );
}
