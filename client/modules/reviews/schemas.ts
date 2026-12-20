import { z } from "zod";

export const RATINGS = [1, 2, 3, 4, 5] as const;
export const RECOMMENDS = ["yes", "unsure", "no"] as const;
export const MAX_POINTS = 5;
export const TITLE_MAX = 80;
export const BODY_MIN = 10;
export const BODY_MAX = 2000;

const point = z.string().trim().min(2).max(80);
export const isPoint = (text: string) => point.safeParse(text).success;
const points = z.array(point).max(MAX_POINTS);

/** Mirrors the server's rules (PRD §3.16). The button waits until it passes, so
 * it has no messages. */
export const reviewSchema = z.object({
  rating: z.number().min(1).max(5),
  recommend: z.enum(RECOMMENDS).optional(),
  title: z.string().trim().min(3).max(TITLE_MAX),
  pros: points,
  cons: points,
  body: z.string().trim().min(BODY_MIN).max(BODY_MAX),
});
export type ReviewValues = z.infer<typeof reviewSchema>;

export const EMPTY_REVIEW: ReviewValues = {
  rating: 0,
  title: "",
  pros: [],
  cons: [],
  body: "",
};
