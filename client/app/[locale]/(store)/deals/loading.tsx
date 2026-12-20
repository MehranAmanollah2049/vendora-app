import { ProductsSkeleton } from "~/views/products/products-view";

/** Opens the page at once; the deals follow. */
export default function DealsLoading() {
  return <ProductsSkeleton deals />;
}
