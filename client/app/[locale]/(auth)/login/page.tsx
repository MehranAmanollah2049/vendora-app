import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";

import { getT } from "~/i18n/get-t";
import type { Locale } from "~/i18n/routing";
import { LoginView } from "~/views/login/login-view";

type Props = PageProps<"/[locale]/login">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getT((await params).locale as Locale, "auth");
  return { title: t("signIn.pageTitle") };
}

export default async function Page({ params }: Props) {
  setRequestLocale((await params).locale);
  return <LoginView />;
}
