import type { StoryRing } from "./types";

export const allSeen = (ring: StoryRing, seen: string[]) =>
  ring.stories.every((s) => seen.includes(s.id));

/** The row: unseen stores first (newest first, as the server sends them),
 * then seen ones (PRD §4.26). */
export function rowOrder(rings: StoryRing[], seen: string[]) {
  return [
    ...rings.filter((r) => !allSeen(r, seen)),
    ...rings.filter((r) => allSeen(r, seen)),
  ];
}

/** Where a store starts: its first unseen story, or the first when all are
 * seen. */
export function resumeAt(ring: StoryRing, seen: string[]) {
  const i = ring.stories.findIndex((s) => !seen.includes(s.id));
  return i === -1 ? 0 : i;
}
