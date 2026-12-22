export const walletKeys = {
  all: ["wallet"] as const,
  /** One page, or `"all"`: the pages loaded so far on phones. */
  transactions: (type: string, period: string, page: number | "all") =>
    [...walletKeys.all, "transactions", type, period, page] as const,
};
