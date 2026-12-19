import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { Ripple } from "~/ui/ripple";

import type { TopCategory } from "../types";

/** "Top brands in Fashion": pills that open the brand pages. */
export function TopBrands({
  category,
  onLeave,
}: {
  category: TopCategory;
  onLeave?: () => void;
}) {
  const t = useT("categories");
  if (category.brands.length === 0) return null;
  return (
    <section className="flex flex-col gap-3">
      <h3 className="font-sans text-sm font-semibold">
        {t("brands", { name: category.shortName })}
      </h3>
      <BrandPills brands={category.brands} onLeave={onLeave} />
    </section>
  );
}

export function BrandPills({
  brands,
  onLeave,
}: {
  brands: TopCategory["brands"];
  onLeave?: () => void;
}) {
  return (
    <ul className="flex flex-wrap gap-2">
      {brands.map(({ slug, name }) => (
        <li key={slug}>
          <Link
            href={`/brands/${slug}`}
            onClick={onLeave}
            className="border-border font-display hover:bg-muted focus-visible:ring-ring relative flex h-9 items-center rounded-full border px-3.5 text-sm font-bold tracking-[-0.01em] transition-colors duration-200 outline-none before:absolute before:inset-x-0 before:-inset-y-1 focus-visible:ring-2 focus-visible:ring-offset-2"
          >
            <Ripple />
            {name}
          </Link>
        </li>
      ))}
    </ul>
  );
}
