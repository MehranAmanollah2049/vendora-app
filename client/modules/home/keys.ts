// Apart from queries.ts: the server page fills the cache under this key too.
export const homeKeys = {
  page: (locale: string) => ["home", locale] as const,
};
