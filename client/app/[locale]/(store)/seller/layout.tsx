import { AccountGuest } from "~/views/account/account-guest";
import { SellerShell } from "~/widgets/seller-shell/seller-shell";

/** The seller panel (PRD §12.7). Panels render on the client (PRD §13.1). */
export default function SellerLayout({
  children,
}: LayoutProps<"/[locale]/seller">) {
  return <SellerShell guest={<AccountGuest />}>{children}</SellerShell>;
}
