"use client";

import { ArrowDown01Icon } from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";

import { AnimatedNumber } from "~/components/animated-number";
import { dirOf, type Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import type { ProductDetail, ProductSpec } from "~/modules/products/types";
import { Icon } from "~/ui/icon";
import { useFilterText } from "~/widgets/product-list/use-filter-text";

import { LINK, SPECS_ID, ToPart } from "./parts";

const SHOWN = 6;

/** The first few specs as tiles (PRD §12.4), on desktop only. */
export function KeyFeatures({
  groups,
}: {
  groups: ProductDetail["specGroups"];
}) {
  const t = useT("product");
  const specs = groups.flatMap((g) => g.specs).slice(0, SHOWN);
  if (specs.length === 0) return null;
  return (
    <div className="flex flex-col gap-2.5 max-md:hidden">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-sans text-sm font-semibold">{t("keyFeatures")}</h2>
        <ToPart part={SPECS_ID} className={LINK}>
          {t("allSpecs")}
          <Icon
            icon={ArrowDown01Icon}
            size={14}
            className="transition-transform duration-300 group-hover/link:translate-y-0.5 motion-reduce:transition-none"
          />
        </ToPart>
      </div>
      <dl className="grid grid-cols-2 gap-2 xl:grid-cols-3">
        {specs.map((spec) => (
          <div
            key={spec.key}
            className="bg-muted flex min-w-0 flex-col gap-[3px] rounded-lg px-3 py-2.5"
          >
            <dt className="text-muted-foreground text-xs">{spec.name}</dt>
            <dd className="text-[13px] leading-[1.35] font-semibold">
              <SpecValue spec={spec} />
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** "256 GB": a number and its unit. */
const AMOUNT = /^(\d+(?:\.\d+)?) (\S+)$/;

/** "5000 mAh", "Yes", "Bluetooth, Wi-Fi". */
export function SpecValue({ spec }: { spec: ProductSpec }) {
  const t = useT("product");
  const locale = useLocale() as Locale;
  const text = useFilterText();
  if (spec.type === "boolean") return t(spec.value ? "yes" : "no");
  if (spec.type === "text") {
    return spec.values
      .map((value) => {
        const [, number, unit] = AMOUNT.exec(value) ?? [];
        return number && unit
          ? `${text.number(Number(number))} ${text.unit(unit)}`
          : text.label(value);
      })
      .join(dirOf(locale) === "rtl" ? "، " : ", ");
  }
  return (
    <>
      <AnimatedNumber value={spec.value} /> {text.unit(spec.unit)}
    </>
  );
}
