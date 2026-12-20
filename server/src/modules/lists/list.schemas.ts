import { z } from "zod";

const id = z.string().regex(/^[0-9a-f]{24}$/i, "Must be an id");

export const createListBody = z.strictObject({
  name: z.string().trim().min(1).max(40),
});
export type CreateListBody = z.infer<typeof createListBody>;

export const itemParams = z.strictObject({ id, productId: id });
export type ItemParams = z.infer<typeof itemParams>;
