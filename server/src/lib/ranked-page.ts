/** An item's place in a list, compared part by part; its id comes last, so no
 * two are equal. */
export type Rank = [...by: number[], id: string];
type Ranked<T> = { item: T; rank: Rank };

function compare(a: Rank, b: Rank): number {
  const i = a.findIndex((part, i) => part !== b[i]);
  return i < 0 ? 0 : a[i]! < b[i]! ? -1 : 1;
}

/** The smallest rank first. */
export const rankItems = <T>(
  items: T[],
  rankOf: (item: T) => Rank,
): Ranked<T>[] =>
  items
    .map((item) => ({ item, rank: rankOf(item) }))
    .sort((a, b) => compare(a.rank, b.rank));

const toCursor = (rank: Rank) => rank.join("_");
const fromCursor = (cursor: string): Rank => {
  const parts = cursor.split("_");
  return [...parts.slice(0, -1).map(Number), parts.at(-1)!];
};

/** What a cursor of `numbers` numbers and an id looks like. */
export const cursorPattern = (numbers: number) =>
  new RegExp(`^(-?\\d{1,16}(\\.\\d{1,16})?_){${numbers}}[0-9a-f]{24}$`);

/** The page after `cursor`, and where the next one starts. */
export function pageOf<T>(
  ranked: Ranked<T>[],
  cursor: string | undefined,
  size: number,
) {
  const after = cursor && fromCursor(cursor);
  const left = after
    ? ranked.filter(({ rank }) => compare(rank, after) > 0)
    : ranked;
  const shown = left.slice(0, size);
  return {
    items: shown.map(({ item }) => item),
    nextCursor: left.length > size ? toCursor(shown.at(-1)!.rank) : null,
  };
}
