import type { Visit } from "./types";

/** The visits by calendar day in the user's time zone, the newest first. */
export function byDay(visits: Visit[]): [Date, Visit[]][] {
  const days = Map.groupBy(visits, (v) => new Date(v.visitedAt).toDateString());
  return [...days.values()].map((day) => [new Date(day[0]!.visitedAt), day]);
}
