export const orderKeys = {
  all: ["orders"] as const,
  one: (id: string, locale: string) => [...orderKeys.all, id, locale] as const,
  active: (locale: string) => [...orderKeys.all, "active", locale] as const,
};
