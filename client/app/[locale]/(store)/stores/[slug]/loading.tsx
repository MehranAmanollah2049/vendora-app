import { ProductsSkeleton } from "~/views/products/products-view";

/** Opens the page at once; the store and its products follow. */
export default function StoreLoading() {
  return <ProductsSkeleton store />;
}
