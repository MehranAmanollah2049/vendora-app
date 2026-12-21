import { z } from "zod";

export const searchQuery = z.strictObject({
  q: z.string().trim().min(2).max(200),
});
export type SearchQuery = z.infer<typeof searchQuery>;

// Not `z.coerce`: it reads an empty text as 0.
const degrees = (max: number) =>
  z
    .string()
    .regex(/^-?\d+(\.\d+)?$/, "Must be a number")
    .transform(Number)
    .pipe(z.number().min(-max).max(max));

export const reverseQuery = z.strictObject({
  lat: degrees(90),
  lng: degrees(180),
});
export type ReverseQuery = z.infer<typeof reverseQuery>;
