"use client";

import { RadioGroup } from "@base-ui/react/radio-group";
import {
  ArrowDown01Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  CheckmarkBadge01Icon,
  DashboardSquare01Icon,
  DeliveryTruck01Icon,
  DiscountIcon,
  DollarCircleIcon,
  Money03Icon,
  Search01Icon,
  StarIcon,
  Store01Icon,
} from "@hugeicons/core-free-icons";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState, type ReactNode } from "react";

import { Collapse } from "~/components/collapse";
import {
  CheckRow,
  FilterSection,
  OptionChip,
  RadioRow,
  RangeFields,
  RowCount,
  SwitchRow,
} from "~/components/filter-controls";
import { Glide } from "~/components/glide";
import { Swap } from "~/components/swap";
import { useHydrated } from "~/hooks/use-hydrated";
import { useT } from "~/i18n/use-t";
import { parseMoney } from "~/lib/money";
import { normalizeSearch } from "~/lib/normalize-search";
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
import {
  useVoiceField,
  VoiceButton,
  VoiceStatus,
} from "~/widgets/search/voice";

import { attributeIcon } from "./filter-icons";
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

const toggled = (list: string[], value: string, on: boolean) =>
  on ? [...list, value] : list.filter((v) => v !== value);

const parseNumber = (text: string) => {
  const n = Number(toAsciiDigits(text).replace(/[,\s]/g, "") || NaN);
  return Number.isNaN(n) || n < 0 ? null : n;
};

/** Every filter section, in the order of PRD §4.17: the same in the desktop
 * sidebar and the phone sheet. */
export function FilterPanel({ facets, filters, onChange, onAim }: FilterProps) {
  const t = useT("filters");
  const text = useFilterText();
  const hydrated = useHydrated();
  const reduce = useReducedMotion();
  const [flipped, setFlipped] = useState<Record<string, boolean>>({});

  const section = (
    key: string,
    title: string,
    icon: IconSvgElement,
    count: number,
    open: boolean,
    children: ReactNode,
  ) => (
    // Another category brings other sections: they open and close in place.
    <motion.div
      key={key}
      initial={{ height: 0 }}
      animate={{
        height: "auto",
        transitionEnd: { overflow: "visible" },
      }}
      exit={{ height: 0, overflow: "hidden" }}
      transition={{ duration: reduce ? 0 : 0.2, ease: [0.2, 0.8, 0.2, 1] }}
      style={{ overflow: "hidden" }}
      // Room for the rows' hover, as inside a section.
      className="-mx-2 px-2"
    >
      <FilterSection
        icon={icon}
        title={title}
        count={count}
        open={flipped[key] ?? open}
        onToggle={() =>
          setFlipped({ ...flipped, [key]: !(flipped[key] ?? open) })
        }
      >
        {children}
      </FilterSection>
    </motion.div>
  );

  const price = facets.price && priceBounds(facets.price);
  const flags = [
    ["in_stock", t("inStock"), facets.inStock],
    ["ships_within", t("shipsWithin"), facets.shipsWithin],
    ["warranty", t("warranty"), facets.warranty],
  ] as const;

  return (
    // Until React runs, nothing in it can react.
    <fieldset disabled={!hydrated} className="min-w-0 disabled:opacity-60">
      <legend className="sr-only">{t("title")}</legend>
      <AnimatePresence initial={false}>
        {section(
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
        )}
        {facets.brands.length > 0 &&
          section(
            "brand",
            t("brand"),
            CheckmarkBadge01Icon,
            filters.brand.length,
            true,
            <BrandList
              brands={facets.brands}
              chosen={filters.brand}
              onChange={(brand) => onChange({ brand })}
            />,
          )}
        {price &&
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
          )}
        {facets.attributes.map((facet, i) =>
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
        )}
        {section(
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
        )}
        {section(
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
        )}
        {facets.sellers.length > 0 &&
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
          )}
        {section(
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
        )}
      </AnimatePresence>
    </fieldset>
  );
}

const Rows = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-col gap-0.5">{children}</div>
);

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

function BrandList({
  brands,
  chosen,
  onChange,
}: {
  brands: Facets["brands"];
  chosen: string[];
  onChange: (brands: string[]) => void;
}) {
  const t = useT("filters");
  const [search, setSearch] = useState("");
  const [all, setAll] = useState(false);
  const [scope, voice] = useVoiceField({
    meaning: "brands",
    onText: setSearch,
    onDone: setSearch,
  });
  // Half a sentence finds nothing.
  const words = voice.busy ? "" : normalizeSearch(search);
  // The slug is the English name, so "apple" finds اپل too.
  const matches = (brand: { slug: string; name: string }) =>
    normalizeSearch(`${brand.name} ${brand.slug}`).includes(words);
  const many = brands.length > FEW_BRANDS;
  // The hidden ones aren't drawn at all: there can be dozens.
  const shown = brands.filter((brand, i) =>
    words
      ? matches(brand)
      : all || i < FEW_BRANDS || chosen.includes(brand.slug),
  );
  return (
    <div className="flex flex-col">
      {many && (
        <div ref={scope} className="mb-2">
          <label className="bg-muted text-faint focus-within:border-foreground focus-within:bg-background flex h-10 items-center gap-2 rounded-lg border border-transparent px-3 transition-colors duration-200 md:h-[38px]">
            <Icon icon={Search01Icon} size={16} />
            <input
              type="search"
              value={search}
              onChange={(event) => {
                voice.stop();
                setSearch(event.target.value);
              }}
              placeholder={t("searchBrands", { count: brands.length })}
              aria-label={t("searchBrands", { count: brands.length })}
              className="text-foreground placeholder:text-faint min-w-0 flex-1 bg-transparent text-base outline-none md:text-[13px] [&::-webkit-search-cancel-button]:hidden"
            />
            <VoiceButton voice={voice} className="-me-2" />
          </label>
          <VoiceStatus state={voice.state} />
        </div>
      )}
      {/* Wider than the column, so a row's hover and focus aren't clipped. */}
      <div className="-mx-2">
        <Glide on={shown.map((b) => b.slug).join()}>
          <div className="flex flex-col gap-0.5 px-2">
            {shown.map(({ slug, name, count }) => (
              <CheckRow
                key={slug}
                label={name}
                count={count}
                checked={chosen.includes(slug)}
                onChange={(next) => onChange(toggled(chosen, slug, next))}
              />
            ))}
          </div>
        </Glide>
      </div>
      <Collapse show={!!words && shown.length === 0}>
        <p role="status" className="text-faint py-2 text-[13px]">
          {t("noBrand")}
        </p>
      </Collapse>
      <Collapse show={many && !words}>
        <button
          type="button"
          aria-expanded={all}
          onClick={() => setAll(!all)}
          className="text-link hover:text-link-hover focus-visible:ring-ring inline-flex h-11 items-center gap-1 rounded-md text-[13px] font-semibold transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset md:h-8"
        >
          {all ? t("showLess") : t("showAllBrands", { count: brands.length })}
          <Icon
            icon={ArrowDown01Icon}
            size={14}
            className={cn(
              "transition-transform duration-300 motion-reduce:transition-none",
              all && "rotate-180",
            )}
          />
        </button>
      </Collapse>
    </div>
  );
}

/** "Any", then each step up. */
function Steps<N extends number>({
  label,
  steps,
  counts,
  value,
  nameOf,
  onChange,
  children,
}: {
  label: string;
  steps: readonly N[];
  counts: Record<string, number>;
  value: N | null;
  nameOf: (step: N) => string;
  onChange: (step: N | null) => void;
  children: (step: N) => ReactNode;
}) {
  const t = useT("filters");
  const off = (step: N) => !counts[step] && step !== value;
  return (
    <RadioGroup
      aria-label={label}
      value={String(value ?? 0)}
      onValueChange={(next) => {
        const step = steps.find((n) => String(n) === next) ?? null;
        if (step === null || !off(step)) onChange(step);
      }}
      className="flex flex-col gap-0.5"
    >
      <RadioRow value="0" checked={value === null} count={1} label={t("any")}>
        {t("any")}
      </RadioRow>
      {steps.map((step) => (
        <RadioRow
          key={step}
          value={String(step)}
          checked={step === value}
          count={counts[step] ?? 0}
          label={nameOf(step)}
        >
          {children(step)}
        </RadioRow>
      ))}
    </RadioGroup>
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
    return (
      <RangeFields
        label={name}
        icon={attributeIcon(key)}
        unit={text.unit(facet.unit)}
        min={facet.min}
        max={facet.max}
        {...chosenRange(attrs, key)}
        format={text.number}
        parse={parseNumber}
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
