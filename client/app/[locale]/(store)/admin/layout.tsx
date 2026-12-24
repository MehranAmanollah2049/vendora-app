import { AccountGuest } from "~/views/account/account-guest";
import { AdminShell } from "~/widgets/admin-shell/admin-shell";

/** The admin panel (PRD §12.8). Panels render on the client (PRD §13.1). */
export default function AdminLayout({
  children,
}: LayoutProps<"/[locale]/admin">) {
  return <AdminShell guest={<AccountGuest />}>{children}</AdminShell>;
}
