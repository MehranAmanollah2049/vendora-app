// Written from PRD §7.3 (Requests). Unknown response fields are ignored.

export type RequestStatus = "pending" | "approved" | "rejected" | "cancelled";

export type SellerStore = {
  storeName: string;
  storeSlug: string;
  description: string;
  businessType: "individual" | "company";
  contact: { email: string; phone: string };
  address: { country: string; city: string; line1: string };
};

export type PartnerRequest = {
  id: string;
  type: "seller" | "admin" | "close_store";
  status: RequestStatus;
  /** `null` for an admin request. */
  store: SellerStore | null;
  /** Set on `rejected`. */
  reason: string | null;
  createdAt: string;
  updatedAt: string;
};

/** The seller's own store. */
export type MyStore = {
  name: string;
  slug: string;
  status: "active" | "suspended";
};

/** The latest of each; `null`: none, or the latest was cancelled. */
export type MyRequests = {
  seller: PartnerRequest | null;
  admin: PartnerRequest | null;
  /** Asking to close the current store; pending or rejected only. */
  closeStore: PartnerRequest | null;
  store: MyStore | null;
};

export type SendRequestInput =
  | { type: "seller"; payload: Omit<SellerStore, "storeSlug"> }
  | { type: "admin" }
  | { type: "close_store" };
