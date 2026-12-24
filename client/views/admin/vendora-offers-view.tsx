"use client";

import { SellerScopeContext } from "~/modules/seller/scope";
import { SellerCodesView } from "~/views/seller/codes-view";
import { SellerOffersView } from "~/views/seller/offers-view";
import { SellProductView } from "~/views/seller/sell-product-view";
import { SellSearchView } from "~/views/seller/sell-search-view";

/**
 * Vendora offers (10H, PRD §12.8, boards `AdminVendoraOffers` and their
 * `Mobile…` / `…Empty`): the seller's My offers and Sell pages, for the
 * platform store.
 */
export function VendoraOffersView() {
  return (
    <SellerScopeContext value="vendora">
      <SellerOffersView />
    </SellerScopeContext>
  );
}

export function VendoraSellSearchView() {
  return (
    <SellerScopeContext value="vendora">
      <SellSearchView />
    </SellerScopeContext>
  );
}

export function VendoraSellProductView({ id }: { id: string }) {
  return (
    <SellerScopeContext value="vendora">
      <SellProductView id={id} />
    </SellerScopeContext>
  );
}

/** Discount codes (10L, boards `AdminCodes`, `MobileAdminCodes` and their
 * `…Empty`): the seller's Codes page for the platform's own codes. */
export function PlatformCodesView() {
  return (
    <SellerScopeContext value="vendora">
      <SellerCodesView />
    </SellerScopeContext>
  );
}
