import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";

import { getT } from "~/i18n/get-t";
import type { Locale } from "~/i18n/routing";
import { CartView } from "~/views/cart/cart-view";

type Props = PageProps<"/[locale]/cart">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getT((await params).locale as Locale, "cart");
  return { title: t("title") };
}

export default async function CartPage({ params }: Props) {
  setRequestLocale((await params).locale);
  return <CartView />;
}
