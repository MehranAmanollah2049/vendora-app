import { Menu01Icon } from "@hugeicons/core-free-icons";

import { Logo } from "~/components/logo";
import { QUICK_LINKS } from "~/config/nav";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";

import { DeliveryPlace } from "./delivery-place";
import { HeaderActions } from "./header-actions";
import { SearchForm } from "./search-form";

const LINK =
  "text-muted-foreground hover:text-foreground focus-visible:ring-ring relative flex h-11 items-center gap-1.5 rounded-lg px-2.5 text-[13px] whitespace-nowrap transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset max-lg:px-1.5";

const Divider = () => (
  <span aria-hidden className="bg-border h-[18px] w-px shrink-0" />
);

/** The desktop header (PRD §12.1, boards `Header` and `HeaderGuest`). */
export function SiteHeader() {
  const t = useT("shell");
  return (
    <header className="bg-background border-border relative z-20 border-b max-md:hidden">
      <div className="mx-auto flex h-16 max-w-[1320px] items-center gap-7 px-6">
        <Link
          href="/"
          aria-label={t("homeLabel")}
          className="focus-visible:ring-ring flex shrink-0 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-offset-4"
        >
          <Logo size={34} />
        </Link>
        <SearchForm className="h-[42px] min-w-0 flex-[0_1_450px] gap-2.5 rounded-full px-4 text-sm" />
        <HeaderActions />
      </div>
      <nav
        aria-label={t("main")}
        className="mx-auto flex h-11 max-w-[1320px] items-center gap-0.5 px-6"
      >
        {/* Opens the mega menu once it exists (task 2D). */}
        <Link
          href="/categories"
          className="font-display focus-visible:ring-ring relative flex h-11 items-center gap-[7px] rounded-lg pe-3 text-sm font-bold whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-inset"
        >
          <Ripple className="inset-y-1 -start-2" />
          <Icon icon={Menu01Icon} size={18} />
          {t("categories")}
        </Link>
        <Divider />
        {QUICK_LINKS.map(({ key, href, icon }) => (
          <Link key={key} href={href} className={LINK}>
            <Ripple className="inset-y-1" />
            <Icon icon={icon} size={16} className="max-lg:hidden" />
            {t(key)}
          </Link>
        ))}
        <Divider />
        <Link href="/account/partner" className={LINK}>
          <Ripple className="inset-y-1" />
          {t("sell")}
        </Link>
        <DeliveryPlace as="label" />
      </nav>
    </header>
  );
}
