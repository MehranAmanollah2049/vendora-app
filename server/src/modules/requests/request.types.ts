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

/** The seller's own store, as the Become a partner page shows it. */
export type MyStore = {
  name: string;
  slug: string;
  status: "active" | "suspended";
};
