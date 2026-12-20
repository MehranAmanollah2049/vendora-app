import {
  createSerializer,
  parseAsString,
  type inferParserType,
} from "nuqs/server";

import type { ProductDetail, ProductOffer, ProductVariant } from "./types";

/** The chosen variant and seller in the product page's URL. */
export const choiceParsers = { variant: parseAsString, offer: parseAsString };
export const withChoice = createSerializer(choiceParsers);

type Choice = { variant: ProductVariant; offer: ProductOffer | undefined };

/** What a URL stands for. Without one, or with something that is gone: the
 * variant with the lowest price, from its buy-box seller, as on the card. A
 * seller that is gone leaves its variant. */
export function choiceOf(
  { variants }: Pick<ProductDetail, "variants">,
  params: inferParserType<typeof choiceParsers>,
): Choice {
  const price = (v: ProductVariant) => v.offers[0]?.price ?? Infinity;
  const variant =
    variants.find((v) => v.offers.some((o) => o.id === params.offer)) ??
    variants.find((v) => v.id === params.variant) ??
    variants.reduce((best, v) => (price(v) < price(best) ? v : best));
  return {
    variant,
    offer:
      variant.offers.find((o) => o.id === params.offer) ?? variant.offers[0],
  };
}

/** The variant an option leads to; `undefined` when it is sold out. What was
 * picked above it stays; the pickers below move on to what is in stock. */
export function variantFor(
  { axes, variants }: Pick<ProductDetail, "axes" | "variants">,
  from: ProductVariant,
  axis: number,
  value: string,
): ProductVariant | undefined {
  const keys = axes.map((a) => a.key);
  const same = (v: ProductVariant, key: string) =>
    v.attrs[key] === from.attrs[key];
  const kept = (v: ProductVariant) =>
    keys.slice(axis + 1).filter((key) => same(v, key)).length;
  return variants
    .filter(
      (v) =>
        v.offers.length > 0 &&
        v.attrs[keys[axis]!] === value &&
        keys.slice(0, axis).every((key) => same(v, key)),
    )
    .sort((a, b) => kept(b) - kept(a))[0];
}
