import { z } from "zod";

export const DASHBOARD_DAYS = [7, 30] as const;

export const dashboardQuery = z.strictObject({
  days: z.coerce
    .number()
    .pipe(z.union(DASHBOARD_DAYS.map((d) => z.literal(d))))
    .default(30),
});
export type DashboardQuery = z.infer<typeof dashboardQuery>;
