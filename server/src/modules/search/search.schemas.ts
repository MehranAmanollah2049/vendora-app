import { z } from "zod";

export const suggestQuery = z.strictObject({
  q: z.string().trim().min(2).max(100),
});
export type SuggestQuery = z.infer<typeof suggestQuery>;

const guess = z.string().trim().min(1).max(100);
/** `?q=…&q=…`: what the browser may have heard, the likeliest first. */
export const heardQuery = z.strictObject({
  /** Searching the brands, not the products. */
  in: z.literal("brands").optional(),
  q: z
    .union([guess, z.array(guess).min(1).max(5)])
    .transform((guesses) => [guesses].flat()),
});
export type HeardQuery = z.infer<typeof heardQuery>;
