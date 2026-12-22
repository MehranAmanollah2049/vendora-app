import { z } from "zod";

const id = z.string().regex(/^[0-9a-f]{24}$/i, "Must be an id");

/** Creating or renaming. */
export const listNameBody = z.strictObject({
  name: z.string().trim().min(1).max(40),
});
export type ListNameBody = z.infer<typeof listNameBody>;

export const listParams = z.strictObject({ id });
export type ListParams = z.infer<typeof listParams>;

export const itemParams = z.strictObject({ id, productId: id });
export type ItemParams = z.infer<typeof itemParams>;

export const moveBody = z.strictObject({ toListId: id });
export type MoveBody = z.infer<typeof moveBody>;
