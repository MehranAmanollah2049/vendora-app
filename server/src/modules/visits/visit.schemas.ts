import { z } from "zod";

const productId = z.string().regex(/^[0-9a-f]{24}$/i, "Must be an id");

export const recordVisitBody = z.strictObject({ productId });
export type RecordVisitBody = z.infer<typeof recordVisitBody>;

export const visitParams = z.strictObject({ productId });
export type VisitParams = z.infer<typeof visitParams>;
