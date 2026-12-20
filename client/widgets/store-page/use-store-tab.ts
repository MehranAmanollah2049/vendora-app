import { parseAsStringLiteral, useQueryState } from "nuqs";

export const STORE_TABS = ["products", "reviews"] as const;
export type StoreTab = (typeof STORE_TABS)[number];

/** The store page's tab, in the URL. */
export const useStoreTab = () =>
  useQueryState(
    "tab",
    parseAsStringLiteral(STORE_TABS).withDefault("products"),
  );
