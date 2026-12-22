import type { RequestFields, SellerPayload } from "./request.model.js";

/** The `Request` shape the API returns (PRD §7.3). */
export type PublicRequest = {
  id: string;
  type: RequestFields["type"];
  status: RequestFields["status"];
  /** `null` for an admin request. */
  store: SellerPayload | null;
  /** Why an admin rejected it. */
  reason: string | null;
  createdAt: string;
  updatedAt: string;
};
