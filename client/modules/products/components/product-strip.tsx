import type { ProductCardData } from "../types";
import { ProductCard } from "./product-card";

/** Phones show 2 × 2, tablets 4 in a row, desktops 5: each card's outer
 * corners. */
const CORNERS = [
  "max-md:rounded-ss-[13px] md:rounded-s-[11px]",
  "max-md:rounded-se-[13px]",
  "max-md:rounded-es-[13px]",
  "max-md:rounded-ee-[13px] md:max-lg:rounded-e-[11px]",
  "rounded-e-[11px]",
];

/** One row of up to 5 products, joined by their hairlines (PRD §14.5). */
export const ProductStrip = ({ products }: { products: ProductCardData[] }) => (
  <ul className="bg-border grid grid-cols-2 gap-px rounded-[14px] p-px md:grid-cols-4 md:rounded-xl lg:grid-cols-5">
    {CORNERS.map((corners, i) => {
      const product = products[i];
      return (
        <li
          key={product?.id ?? i}
          aria-hidden={!product || undefined}
          className={i === 4 ? "min-w-0 max-lg:hidden" : "min-w-0"}
        >
          {product ? (
            <ProductCard product={product} className={corners} />
          ) : (
            <div className={`bg-background h-full ${corners}`} />
          )}
        </li>
      );
    })}
  </ul>
);
