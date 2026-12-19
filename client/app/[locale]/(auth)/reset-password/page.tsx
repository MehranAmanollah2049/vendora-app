import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";

import { getT } from "~/i18n/get-t";
import type { Locale } from "~/i18n/routing";
import { ResetPasswordView } from "~/views/reset-password/reset-password-view";

type Props = PageProps<"/[locale]/reset-password">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getT((await params).locale as Locale, "auth");
  // The URL holds a secret: never send it to another site.
  return { title: t("reset.pageTitle"), referrer: "no-referrer" };
}

export default async function Page({ params }: Props) {
  setRequestLocale((await params).locale);
  return <ResetPasswordView />;
}
