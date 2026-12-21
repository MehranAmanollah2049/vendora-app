import type { OrderFields } from "./order.model.js";

/** What `POST /checkout` answers with (PRD §7.3). */
export type PublicOrder = {
  id: string;
  number: string;
  status: OrderFields["status"];
  /** Cents. */
  total: number;
  /** Until then its items are held. */
  expiresAt: string;
};
