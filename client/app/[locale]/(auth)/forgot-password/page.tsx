import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";

import { getT } from "~/i18n/get-t";
import type { Locale } from "~/i18n/routing";
import { ForgotPasswordView } from "~/views/forgot-password/forgot-password-view";

type Props = PageProps<"/[locale]/forgot-password">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getT((await params).locale as Locale, "auth");
  return { title: t("forgot.pageTitle") };
}

export default async function Page({ params }: Props) {
  setRequestLocale((await params).locale);
  return <ForgotPasswordView />;
}
