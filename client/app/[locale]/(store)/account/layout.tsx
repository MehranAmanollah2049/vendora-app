import { AccountGuest } from "~/views/account/account-guest";
import { AccountShell } from "~/widgets/account-shell/account-shell";

/** The user panel (PRD §12.6). Panels render on the client (PRD §13.1). */
export default function AccountLayout({
  children,
}: LayoutProps<"/[locale]/account">) {
  return <AccountShell guest={<AccountGuest />}>{children}</AccountShell>;
}
