import { ProductsSkeleton } from "~/views/products/products-view";

/** Opens the page at once; the brand and its list follow. */
export default function BrandLoading() {
  return <ProductsSkeleton brand />;
}
