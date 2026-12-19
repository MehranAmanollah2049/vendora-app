/** The letters on a store without a logo (PRD §12.10): the first of two words,
 * a camelCase word's capitals, else its first two letters. */
export function storeInitials(name: string): string {
  const words = name.split(/\s+/).filter((word) => /\p{L}/u.test(word));
  const [first = "", second] = words;
  if (second) return Array.from(first)[0]! + Array.from(second)[0]!;
  const capitals = first.match(/\p{Lu}/gu) ?? [];
  return capitals.length > 1
    ? capitals.slice(0, 2).join("")
    : Array.from(first).slice(0, 2).join("").toUpperCase();
}
