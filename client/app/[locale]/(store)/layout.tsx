import { setRequestLocale } from "next-intl/server";

import type { Locale } from "~/i18n/routing";
import { CompareTray } from "~/widgets/compare/compare-tray";
import { TabBar } from "~/widgets/phone-bars/tab-bar";
import { SiteFooter } from "~/widgets/site-footer/site-footer";
import { SiteHeader } from "~/widgets/site-header/site-header";

/** The storefront frame (PRD §12.1, §14.4): header and footer from 768px up,
 * the floating tab bar on phones, where each page brings its own top bar. */
export default async function StoreLayout({
  children,
  params,
}: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  return (
    <>
      <SiteHeader />
      <main className="max-md:has-data-grouped:bg-grouped flex flex-1 flex-col max-md:pb-[calc(108px+env(safe-area-inset-bottom))]">
        {children}
      </main>
      <SiteFooter />
      <CompareTray />
      <TabBar />
    </>
  );
}
