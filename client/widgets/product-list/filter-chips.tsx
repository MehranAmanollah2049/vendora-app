"use client";

import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

import { Collapse } from "~/components/collapse";
import { useHydrated } from "~/hooks/use-hydrated";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import {
  chosenRange,
  chosenValues,
  withAttrs,
} from "~/modules/products/attributes";
import type { Filters } from "~/modules/products/params";
import type { Facets } from "~/modules/products/types";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";

import { priceBounds, useFilterText } from "./use-filter-text";

type Change = Partial<Filters>;
type Chip = { id: string; label: string; remove: Change };

/** One chip per active value, the category first (PRD §4.17). */
export function useFilterChips(
  filters: Filters,
  facets: Facets | undefined,
): Chip[] {
  const t = useT("filters");
  const text = useFilterText();
  const { attrs } = filters;
  const without = (list: string[], value: string) =>
    list.filter((v) => v !== value);
  const nameIn = (
    list: { slug: string; name: string }[] | undefined,
    slug: string,
  ) => list?.find((x) => x.slug === slug)?.name ?? slug;
  const range = (from: string, to: string) => t("range", { from, to });

  const { category } = filters;
  const level = facets?.category;
  const chips: Chip[] = [
    ...(category
      ? [
          {
            id: "category",
            label: nameIn(level && [...level.path, ...level.options], category),
            remove: { category: null },
          },
        ]
      : []),
    ...filters.brand.map((slug) => ({
      id: `brand.${slug}`,
      label: nameIn(facets?.brands, slug),
      remove: { brand: without(filters.brand, slug) },
    })),
    ...filters.seller.map((slug) => ({
      id: `seller.${slug}`,
      label: t("named", {
        name: t("seller"),
        value: nameIn(facets?.sellers, slug),
      }),
      remove: { seller: without(filters.seller, slug) },
    })),
  ];
  const { price_min, price_max } = filters;
  if (price_min !== null || price_max !== null) {
    const bounds = facets?.price && priceBounds(facets.price);
    const from = price_min ?? bounds?.min ?? 0;
    const to = price_max ?? bounds?.max;
    chips.push({
      id: "price",
      label: range(text.money(from), to === undefined ? "" : text.money(to)),
      remove: { price_min: null, price_max: null },
    });
  }
  for (const facet of facets?.attributes ?? []) {
    const { key, name } = facet;
    const add = (id: string, label: string, change: Record<string, string>) =>
      chips.push({
        id: `attr.${key}.${id}`,
        label,
        remove: { attrs: withAttrs(attrs, change) },
      });
    if (facet.type === "number") {
      const { from, to } = chosenRange(attrs, key);
      if (from === null && to === null) continue;
      const value = range(
        text.number(from ?? facet.min),
        [text.number(to ?? facet.max), text.unit(facet.unit)]
          .filter(Boolean)
          .join(" "),
      );
      add("range", t("named", { name, value }), {
        [`${key}_min`]: "",
        [`${key}_max`]: "",
      });
    } else if (facet.type === "boolean") {
      if (attrs[key] === "1") add("on", name, { [key]: "" });
    } else {
      const chosen = chosenValues(attrs, key);
      for (const option of facet.options) {
        if (!chosen.includes(option.value)) continue;
        const value = text.label(option.label);
        add(
          option.value,
          facet.type === "color" ? value : t("named", { name, value }),
          { [key]: without(chosen, option.value).join() },
        );
      }
    }
  }
  if (filters.rating) {
    chips.push({
      id: "rating",
      label: t("starsUp", { count: filters.rating }),
      remove: { rating: null },
    });
  }
  if (filters.discount_min) {
    chips.push({
      id: "discount",
      label: text.discount(filters.discount_min),
      remove: { discount_min: null },
    });
  }
  const flags = [
    ["in_stock", "inStock"],
    ["ships_within", "shipsWithin"],
    ["warranty", "warranty"],
  ] as const;
  for (const [key, label] of flags) {
    if (filters[key]) {
      chips.push({ id: key, label: t(label), remove: { [key]: false } });
    }
  }
  return chips;
}

const CHIP =
  "focus-visible:ring-ring data-disabled:text-faint relative inline-flex shrink-0 items-center gap-1.5 rounded-full border text-[13px] leading-none whitespace-nowrap transition-colors duration-200 outline-none focus-visible:ring-2";

/** Chips come, go and slide over without a jump. */
function Moving({ id, children }: { id: string; children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.li
      key={id}
      layout={reduce ? false : "position"}
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      transition={{ duration: reduce ? 0 : 0.25, ease: [0.2, 0.8, 0.2, 1] }}
      className="shrink-0"
    >
      {children}
    </motion.li>
  );
}

function ActiveChip({
  chip: { label, remove },
  onChange,
}: {
  chip: Chip;
  onChange: (change: Change) => void;
}) {
  const t = useT("filters");
  return (
    <button
      type="button"
      aria-label={t("remove", { name: label })}
      onClick={() => onChange(remove)}
      className={cn(
        CHIP,
        "group/chip border-badge-border bg-muted text-ink-hover hover:bg-border h-8 ps-3 pe-2 font-medium md:h-[30px]",
      )}
    >
      <Ripple />
      {label}
      <Icon
        icon={Cancel01Icon}
        size={14}
        className="text-faint group-hover/chip:text-foreground transition-colors duration-200"
      />
    </button>
  );
}

/** Desktop: above the grid, only while something is active. */
export function FilterChips({
  chips,
  onChange,
}: {
  chips: Chip[];
  onChange: (change: Change) => void;
}) {
  const t = useT("filters");
  return (
    <Collapse show={chips.length > 0}>
      <ul
        aria-label={t("active")}
        className="flex flex-wrap items-center gap-2 px-0.5 pt-0.5 pb-3.5"
      >
        <AnimatePresence initial={false} mode="popLayout">
          {chips.map((chip) => (
            <Moving key={chip.id} id={chip.id}>
              <ActiveChip chip={chip} onChange={onChange} />
            </Moving>
          ))}
        </AnimatePresence>
      </ul>
    </Collapse>
  );
}

/** Phones: a row that scrolls sideways, with a few filters to add. */
export function PhoneFilterChips({
  chips,
  filters,
  onChange,
}: {
  chips: Chip[];
  filters: Filters;
  onChange: (change: Change) => void;
}) {
  const t = useT("filters");
  const hydrated = useHydrated();
  const quick = [
    !filters.discount_min && {
      id: "quick.sale",
      label: t("onSale"),
      add: { discount_min: 1 },
    },
    !filters.ships_within && {
      id: "quick.ships",
      label: t("shipsWithin"),
      add: { ships_within: true },
    },
    !filters.in_stock && {
      id: "quick.stock",
      label: t("inStock"),
      add: { in_stock: true },
    },
  ].filter((chip) => chip !== false);
  return (
    <ul
      aria-label={t("active")}
      className="relative flex [scrollbar-width:none] gap-2 overflow-x-auto px-4 pb-3"
    >
      <AnimatePresence initial={false} mode="popLayout">
        {chips.map((chip) => (
          <Moving key={chip.id} id={chip.id}>
            <ActiveChip chip={chip} onChange={onChange} />
          </Moving>
        ))}
        {quick.map(({ id, label, add }) => (
          <Moving key={id} id={id}>
            <button
              type="button"
              disabled={!hydrated}
              data-disabled={hydrated ? undefined : ""}
              onClick={() => onChange(add as Change)}
              className={cn(CHIP, "border-border bg-background h-8 px-3")}
            >
              <Ripple />
              {label}
            </button>
          </Moving>
        ))}
      </AnimatePresence>
    </ul>
  );
}
