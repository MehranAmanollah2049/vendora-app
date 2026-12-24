"use client";

import { AdminHome } from "./admin-home";
import { AdminDashboardView } from "./dashboard-view";

/** `/admin`: the admin menu on phones, the dashboard on desktop (PRD §12.8),
 * as `/seller` does. */
export function AdminView() {
  return (
    <>
      <div className="flex flex-1 flex-col md:hidden">
        <AdminHome />
      </div>
      <div className="max-md:hidden">
        <AdminDashboardView />
      </div>
    </>
  );
}
