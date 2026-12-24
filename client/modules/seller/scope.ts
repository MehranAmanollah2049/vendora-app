import { createContext, useContext } from "react";

/** Whose seller pages (PRD D26): the seller's own store, or Vendora's in the
 * admin panel (the same endpoints under `/admin/vendora`). */
export type SellerScope = "seller" | "vendora";

/** The admin panel wraps the seller views it reuses in `vendora`. */
export const SellerScopeContext = createContext<SellerScope>("seller");
export const useSellerScope = () => useContext(SellerScopeContext);

/** The API prefix of a scope's seller endpoints. */
export const scopeApi = (scope: SellerScope) =>
  scope === "vendora" ? "/admin/vendora" : "/seller";
