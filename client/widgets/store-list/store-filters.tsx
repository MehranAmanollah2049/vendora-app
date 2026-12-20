"use client";

import {
  DashboardSquare01Icon,
  DeliveryTruck01Icon,
  Location01Icon,
  StarIcon,
  Store01Icon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";

import { CheckRow, OptionChip, SwitchRow } from "~/components/filter-controls";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { normalizeSearch } from "~/lib/normalize-search";
import { formatNumber } from "~/lib/numbers";
import {
  STORE_RATINGS,
  STORE_TYPES,
  type StoreFilters,
} from "~/modules/stores/params";
import type { StoreFacets } from "~/modules/stores/types";
import type { Chip, QuickChip } from "~/widgets/product-list/filter-chips";
import {
  FilterSections,
  Rows,
  SearchList,
  Steps,
  toggled,
} from "~/widgets/product-list/filter-parts";

type Change = Partial<StoreFilters>;

/** How many countries show before "Show all". */
const FEW_COUNTRIES = 5;

/** What the values are called, in the panel and on the chips. */
function useNames() {
  const t = useT();
  const locale = useLocale() as Locale;
  return {
    rating: (step: number) =>
      t("filters.starsUp", { count: formatNumber(step, locale) }),
    type: (type: StoreFilters["type"][number]) =>
      type === "official" ? t("store.official") : t(`stores.types.${type}`),
    deals: t("stores.hasDeals"),
    fast1d: t("filters.shipsWithin"),
  };
}

/** The filters of the stores list (PRD §12.10): the same in the desktop
 * sidebar and the phone sheet. */
export function StoreFilterPanel({
  facets,
  filters,
  onChange,
}: {
  facets: StoreFacets;
  filters: StoreFilters;
  onChange: (change: Change) => void;
}) {
  const t = useT("stores");
  const names = useNames();
  const countries = facets.countries.map(({ code, ...rest }) => ({
    slug: code,
    ...rest,
  }));
  return (
    <FilterSections
      unavailable={t("unavailable")}
      sections={[
        {
          key: "cat",
          title: t("sells"),
          icon: DashboardSquare01Icon,
          count: filters.cat.length,
          open: true,
          children: (
            <Rows>
              {facets.categories.map(({ slug, name, count }) => (
                <CheckRow
                  key={slug}
                  label={name}
                  count={count}
                  checked={filters.cat.includes(slug)}
                  onChange={(on) =>
                    onChange({ cat: toggled(filters.cat, slug, on) })
                  }
                />
              ))}
            </Rows>
          ),
        },
        {
          key: "country",
          title: t("location"),
          icon: Location01Icon,
          count: filters.country.length,
          open: true,
          children: (
            <SearchList
              items={countries}
              few={FEW_COUNTRIES}
              chosen={filters.country}
              onChange={(country) => onChange({ country })}
              // The first guess that is one of them.
              meaning={(guesses) =>
                guesses.find((guess) =>
                  countries.some(({ name }) =>
                    normalizeSearch(name).includes(normalizeSearch(guess)),
                  ),
                ) ?? guesses[0]!
              }
              text={{
                search: t("searchCountries", { count: countries.length }),
                showAll: t("showAllCountries", { count: countries.length }),
                none: t("noCountry"),
              }}
            />
          ),
        },
        {
          key: "rating",
          title: t("rating"),
          icon: StarIcon,
          count: filters.rating ? 1 : 0,
          open: true,
          children: (
            <Steps
              label={t("rating")}
              steps={STORE_RATINGS}
              counts={facets.rating}
              value={filters.rating}
              nameOf={names.rating}
              onChange={(rating) => onChange({ rating })}
            >
              {names.rating}
            </Steps>
          ),
        },
        {
          key: "type",
          title: t("type"),
          icon: Store01Icon,
          count: filters.type.length,
          open: true,
          children: (
            <div
              role="group"
              aria-label={t("type")}
              className="flex flex-wrap gap-2"
            >
              {STORE_TYPES.map((type) => (
                <OptionChip
                  key={type}
                  label={names.type(type)}
                  hex={null}
                  count={facets.type[type]}
                  on={filters.type.includes(type)}
                  onChange={(on) =>
                    onChange({ type: toggled(filters.type, type, on) })
                  }
                />
              ))}
            </div>
          ),
        },
        {
          key: "delivery",
          title: t("delivery"),
          icon: DeliveryTruck01Icon,
          count: Number(filters.deals) + Number(filters.fast1d),
          open: true,
          children: (
            <Rows>
              {(["deals", "fast1d"] as const).map((key) => (
                <SwitchRow
                  key={key}
                  label={names[key]}
                  count={facets[key]}
                  checked={filters[key]}
                  onChange={(on) => onChange({ [key]: on })}
                />
              ))}
            </Rows>
          ),
        },
      ]}
    />
  );
}

/** One chip per active value, and those phones offer to add. */
export function useStoreChips(
  filters: StoreFilters,
  facets: StoreFacets | undefined,
): { chips: Chip<Change>[]; quick: QuickChip<Change>[] } {
  const t = useT("stores");
  const names = useNames();
  const { q, cat, country, type, rating, deals, fast1d } = filters;
  const chips: Chip<Change>[] = [
    ...cat.map((slug) => ({
      id: `cat.${slug}`,
      label: facets?.categories.find((c) => c.slug === slug)?.name ?? slug,
      remove: { cat: toggled(cat, slug, false) },
    })),
    ...country.map((code) => ({
      id: `country.${code}`,
      label: facets?.countries.find((c) => c.code === code)?.name ?? code,
      remove: { country: toggled(country, code, false) },
    })),
    ...type.map((value) => ({
      id: `type.${value}`,
      label: names.type(value),
      remove: { type: toggled(type, value, false) },
    })),
  ];
  const quick: QuickChip<Change>[] = [];
  const offer = (id: string, label: string, on: boolean, add: Change) => {
    if (!on) quick.push({ id: `quick.${id}`, label, add });
  };
  if (rating) {
    chips.push({
      id: "rating",
      label: names.rating(rating),
      remove: { rating: null },
    });
  }
  for (const key of ["deals", "fast1d"] as const) {
    if (filters[key]) {
      chips.push({ id: key, label: names[key], remove: { [key]: false } });
    }
  }
  if (q) chips.push({ id: "q", label: t("quoted", { q }), remove: { q: "" } });

  offer("deals", names.deals, deals, { deals: true });
  offer("rating", names.rating(4.5), rating !== null, { rating: 4.5 });
  offer("fast1d", names.fast1d, fast1d, { fast1d: true });
  return { chips, quick };
}
