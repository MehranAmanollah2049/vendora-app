// Apart from queries.ts: the server page uses these too.
export const brandKeys = {
  index: (locale: string) => ["brands", "index", locale] as const,
};
