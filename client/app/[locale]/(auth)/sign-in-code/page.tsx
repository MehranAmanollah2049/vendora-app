import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";

import { getT } from "~/i18n/get-t";
import type { Locale } from "~/i18n/routing";
import { SignInCodeView } from "~/views/sign-in-code/sign-in-code-view";

type Props = PageProps<"/[locale]/sign-in-code">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getT((await params).locale as Locale, "auth");
  return { title: t("code.pageTitle") };
}

export default async function Page({ params }: Props) {
  setRequestLocale((await params).locale);
  return <SignInCodeView />;
}
