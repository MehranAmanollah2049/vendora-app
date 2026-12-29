"use client";

import { Logo } from "~/components/logo";
import { QUICK_LINKS } from "~/config/nav";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { useScrolledDown } from "~/hooks/use-scrolled-down";
import { Icon } from "~/ui/icon";
import { SearchBox } from "~/widgets/search/search-box";

import { DeliveryPlace } from "./delivery-place";
import { HeaderActions } from "./header-actions";
import { MegaMenu } from "./mega-menu";

const LINK =
  "text-muted-foreground hover:text-foreground focus-visible:ring-ring flex h-11 items-center gap-1.5 rounded-lg px-2.5 text-[13px] whitespace-nowrap transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset max-lg:px-1";

const Divider = () => (
  <span aria-hidden className="bg-border h-[18px] w-px shrink-0" />
);

/** The desktop header (PRD §12.1, boards `Header` and `HeaderGuest`). It
 * sticks, and its link row slides up behind row 1 while scrolling down (back
 * on the way up, or while a key is in it or its menu is open). The slide is
 * a transform, so it stays smooth while the page is busy, and the header
 * keeps its full height in the page, so it never moves the content: the
 * strip it frees is see-through, and `--header` in globals.css shrinks so
 * sticky parts glide up into it. A mouse click leaves focus on a link without
 * keeping the row out; only keyboard focus does. */
export function SiteHeader() {
  const t = useT("shell");
  const down = useScrolledDown(109);
  return (
    <header
      data-site-header
      data-down={down || undefined}
      className="group/header pointer-events-none sticky top-0 z-30 h-[109px] max-md:hidden"
    >
      <div className="bg-background pointer-events-auto relative z-10">
        <div className="mx-auto flex h-16 max-w-[1320px] items-center gap-7 px-6">
          <Link
            href="/"
            aria-label={t("homeLabel")}
            className="focus-visible:ring-ring flex shrink-0 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-offset-4"
          >
            <Logo size={34} />
          </Link>
          <SearchBox
            as="field"
            className="h-[42px] min-w-0 flex-[0_1_450px] gap-2.5 rounded-full px-4 text-sm"
          />
          <HeaderActions />
        </div>
      </div>
      {/* Its hairline stays under row 1 once slid up; the mega menu's panel
          hangs from its bottom edge. */}
      <div className="bg-background border-border pointer-events-auto relative border-b transition-transform duration-350 ease-[cubic-bezier(0.4,0,0.2,1)] group-data-down/header:not-has-focus-visible:not-has-aria-expanded:-translate-y-11 motion-reduce:transition-none">
        <nav
          aria-label={t("main")}
          className="mx-auto flex h-11 max-w-[1320px] items-center gap-0.5 px-6"
        >
          <MegaMenu />
          <Divider />
          {QUICK_LINKS.map(({ key, href, icon }) => (
            <Link key={key} href={href} className={LINK}>
              <Icon icon={icon} size={16} className="max-lg:hidden" />
              {t(key)}
            </Link>
          ))}
          <Divider />
          <Link href="/account/partner" className={LINK}>
            {t("sell")}
          </Link>
          <DeliveryPlace as="label" />
        </nav>
      </div>
    </header>
  );
}
