import { z } from "zod";

export const recordVisitBody = z.strictObject({
  productId: z.string().regex(/^[0-9a-f]{24}$/i, "Must be an id"),
});
export type RecordVisitBody = z.infer<typeof recordVisitBody>;
