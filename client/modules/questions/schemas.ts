import { z } from "zod";

/** PRD §3.16: any length up to these. */
export const LIMITS = { question: 500, answer: 1000 } as const;

export const postSchema = (kind: keyof typeof LIMITS) =>
  z.object({
    body: z.string().trim().min(1).max(LIMITS[kind]),
  });
export type PostValues = { body: string };
