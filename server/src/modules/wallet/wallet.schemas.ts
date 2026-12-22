import { z } from "zod";

/** $1–$10,000 at a time (PRD §4.10), in cents. */
export const MIN_DEPOSIT = 100;
export const MAX_DEPOSIT = 1_000_000;

export const depositBody = z.strictObject({
  amount: z.number().int().min(MIN_DEPOSIT).max(MAX_DEPOSIT),
});
export type DepositBody = z.infer<typeof depositBody>;

export const depositKey = z.uuid().toLowerCase();

export const depositParams = z.strictObject({
  id: z.string().regex(/^[0-9a-f]{24}$/i, "Must be an id"),
});
export type DepositParams = z.infer<typeof depositParams>;

/** `failed`: the payment page sent the buyer back saying the card failed. */
export const verifyDepositBody = z.strictObject({
  failed: z.literal(true).optional(),
});
export type VerifyDepositBody = z.infer<typeof verifyDepositBody>;

/** The filters of the Transactions list: what moved the money. */
export const TRANSACTION_TYPES = [
  "all",
  "deposit",
  "payment",
  "refund",
] as const;
export const TRANSACTION_PERIODS = ["30d", "90d", "all"] as const;

export const transactionsQuery = z.strictObject({
  type: z.enum(TRANSACTION_TYPES).default("all"),
  period: z.enum(TRANSACTION_PERIODS).default("30d"),
  page: z
    .string()
    .regex(/^[1-9]\d{0,4}$/, "Must be a page number")
    .default("1")
    .transform(Number),
});
export type TransactionsQuery = z.infer<typeof transactionsQuery>;
