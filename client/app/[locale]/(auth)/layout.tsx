import type { Viewport } from "next";
import { setRequestLocale } from "next-intl/server";

import type { Locale } from "~/i18n/routing";
import { AuthShell } from "~/widgets/auth-shell/auth-shell";

// The phone keyboard shrinks the page, so the button bar stays above it.
export const viewport: Viewport = { interactiveWidget: "resizes-content" };

export default async function AuthLayout({
  children,
  params,
}: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  return <AuthShell>{children}</AuthShell>;
}
