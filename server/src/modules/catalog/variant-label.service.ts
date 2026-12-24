import { trusted } from "mongoose";

import { localize, localizeDigits, type Locale } from "../../lib/locale.js";
import { Category } from "./category.model.js";
import type { OfferFields } from "./offer.model.js";
import { withInherited } from "./product-detail.service.js";
import type { ProductFields } from "./product.types.js";
import { Variant } from "./variant.model.js";

type ProductPart = Pick<
  ProductFields,
  "categoryId" | "variantAxes" | "images" | "colors"
>;

/** Loads what naming the variants of `entries` needs, once, and returns how
 * to show one: its label ("Black · 256 GB"), its color and its photo. */
export async function describeVariants(
  entries: { offer: Pick<OfferFields, "variantId">; product: ProductPart }[],
  locale: Locale,
) {
  const [variants, categories] = await Promise.all([
    Variant.find({
      _id: trusted({ $in: entries.map((e) => e.offer.variantId) }),
    }).lean(),
    Category.find({
      _id: trusted({ $in: entries.map((e) => e.product.categoryId) }),
    })
      .select("name slug ancestors attributes")
      .lean(),
  ]);
  const defsOf = new Map(
    await Promise.all(
      categories.map(
        async (c) => [String(c._id), (await withInherited(c)).defs] as const,
      ),
    ),
  );

  return (offer: Pick<OfferFields, "variantId">, product: ProductPart) => {
    const variant = variants.find((v) => v._id.equals(offer.variantId));
    const options = product.variantAxes.flatMap((key) => {
      const value = variant?.attrs[key];
      if (value === undefined) return [];
      const def = defsOf.get(String(product.categoryId))?.get(key);
      // A category option, or a seller color (PRD §4.2).
      const option =
        def?.options?.find((o) => o.value === value) ??
        product.colors.find((c) => c.value === value);
      const label = option ? localize(option.label, locale) : value;
      return [{ label: localizeDigits(label, locale), hex: option?.hex }];
    });
    return {
      label: options.map((o) => o.label).join(" · "),
      hex: options.find((o) => o.hex)?.hex ?? null,
      image:
        (product.images[variant?.image ?? 0] ?? product.images[0])?.url ?? null,
    };
  };
}
