import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";

import { getT } from "~/i18n/get-t";
import type { Locale } from "~/i18n/routing";
import { SignupView } from "~/views/signup/signup-view";

type Props = PageProps<"/[locale]/signup">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getT((await params).locale as Locale, "auth");
  return { title: t("signUp.pageTitle") };
}

export default async function Page({ params }: Props) {
  setRequestLocale((await params).locale);
  return <SignupView />;
}
