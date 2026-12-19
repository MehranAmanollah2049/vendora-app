import { z } from "zod";

export const suggestQuery = z.strictObject({
  q: z.string().trim().min(2).max(100),
});
export type SuggestQuery = z.infer<typeof suggestQuery>;
