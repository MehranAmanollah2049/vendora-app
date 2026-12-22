export const orderKeys = {
  all: ["orders"] as const,
  one: (id: string, locale: string) => [...orderKeys.all, id, locale] as const,
  active: (locale: string) => [...orderKeys.all, "active", locale] as const,
  /** One page of a tab, or `"all"`: the pages loaded so far on phones. */
  list: (locale: string, tab: string, q: string, page: number | "all") =>
    [...orderKeys.all, "list", locale, tab, q, page] as const,
};
