"use client";

import { SellerDashboardView } from "./dashboard-view";
import { SellerHome } from "./seller-home";

/** `/seller`: the seller menu on phones, the dashboard on desktop (PRD
 * §12.7), as `/account` does. */
export function SellerView() {
  return (
    <>
      <div className="flex flex-1 flex-col md:hidden">
        <SellerHome />
      </div>
      <div className="max-md:hidden">
        <SellerDashboardView />
      </div>
    </>
  );
}
