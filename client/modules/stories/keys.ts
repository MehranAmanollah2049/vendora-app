// Apart from queries.ts: the server pages fill the cache under these too.
export const storyKeys = {
  all: ["stories"] as const,
  feed: (locale: string) => ["stories", "feed", locale] as const,
  store: (locale: string, slug: string) =>
    ["stories", "store", locale, slug] as const,
  highlights: (locale: string, slug: string) =>
    ["stories", "highlights", locale, slug] as const,
  mine: () => ["stories", "mine"] as const,
  /** Every language's: `own(locale)` starts with it. */
  ownAll: () => ["stories", "own"] as const,
  own: (locale: string) => ["stories", "own", locale] as const,
  ownHighlights: () => ["stories", "own-highlights"] as const,
  comments: (id: string) => ["stories", "comments", id] as const,
  viewers: (id: string) => ["stories", "viewers", id] as const,
};
