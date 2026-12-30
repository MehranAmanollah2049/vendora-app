import type { Metadata, Viewport } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { Suspense } from "react";

import { DemoReset } from "~/components/demo-reset";
import { EarlyClicks } from "~/components/early-clicks";
import { HeadScript } from "~/components/head-script";
import { PageProgress } from "~/components/page-progress";
import { PageSlide } from "~/components/page-slide";
import { getT } from "~/i18n/get-t";
import { dirOf, routing } from "~/i18n/routing";
import { FIRST_LOAD_SCRIPT } from "~/lib/progress";
import { cn } from "~/lib/utils";
import {
  EarlyReads,
  SessionScript,
} from "~/modules/auth/components/session-script";
import { LiveNotifications } from "~/modules/notifications/components/live-notifications";
import { VerifyProvider } from "~/modules/auth/components/verify-dialog";
import { StoriesOnSignIn } from "~/modules/stories/components/stories-on-sign-in";
import { RouterBridge } from "~/i18n/router";
import { QueryProvider } from "~/providers/query-provider";
import { Toaster } from "~/ui/sonner";
import { TooltipProvider } from "~/ui/tooltip";

import { fontVariables } from "./fonts";

import "../globals.css";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: LayoutProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getT(
    hasLocale(routing.locales, locale) ? locale : routing.defaultLocale,
    "meta",
  );
  return { title: t("title"), description: t("description") };
}

// Light theme only (PRD §14.3).
export const viewport: Viewport = {
  themeColor: "#FFFFFF",
  colorScheme: "light",
  viewportFit: "cover",
  // Phone fields are 14px: without it iOS zooms in on focus.
  maximumScale: 1,
};

export default async function LocaleLayout({
  children,
  params,
}: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const t = await getT(locale, "common");
  const dir = dirOf(locale);

  return (
    <html
      lang={locale}
      dir={dir}
      className={cn("h-full antialiased", fontVariables)}
      // SessionScript adds `data-session` before React runs.
      suppressHydrationWarning
    >
      <head>
        <SessionScript />
        <EarlyReads />
        <HeadScript code={FIRST_LOAD_SCRIPT} />
        <EarlyClicks />
      </head>
      <body className="flex min-h-full flex-col">
        {/* It reads the address, which a static page doesn't know. */}
        <Suspense>
          <PageProgress />
        </Suspense>
        <NextIntlClientProvider>
          <QueryProvider>
            <NuqsAdapter>
              <TooltipProvider>
                <PageSlide>{children}</PageSlide>
                <LiveNotifications />
                <StoriesOnSignIn />
                <RouterBridge />
                <DemoReset />
                <VerifyProvider />
                <Toaster dir={dir} closeLabel={t("close")} />
              </TooltipProvider>
            </NuqsAdapter>
          </QueryProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
