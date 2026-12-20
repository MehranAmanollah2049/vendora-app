import { setRequestLocale } from "next-intl/server";
import { notFound, permanentRedirect } from "next/navigation";
import { createLoader } from "nuqs/server";

import { localePath, type Locale } from "~/i18n/routing";
import { fetchPublic } from "~/lib/api-server";
import { choiceParsers, withChoice } from "~/modules/products/choice";
import type { ProductCardData, ProductDetail } from "~/modules/products/types";
import { ProductView } from "~/views/product/product-view";

const loadChoice = createLoader(choiceParsers);

export default async function ProductPage({
  params,
  searchParams,
}: PageProps<"/[locale]/p/[id]/[slug]">) {
  const { id, slug, locale: lang } = await params;
  const locale = lang as Locale;
  setRequestLocale(locale);
  if (!/^[0-9a-f]{24}$/.test(id)) notFound();
  // A merged product answers as the one it became (PRD §4.1).
  const product = await fetchPublic<ProductDetail>(`/products/${id}`, locale);
  // The error page offers to try again.
  if (!product) throw new Error("The product couldn't be loaded");
  const similar = await fetchPublic<ProductCardData[]>(
    `/products/${product.id}/similar`,
    locale,
  );
  const choice = await loadChoice(searchParams);
  if (product.id !== id || product.slug !== slug) {
    const path = localePath(locale, `/p/${product.id}/${product.slug}`);
    permanentRedirect(withChoice(path, choice));
  }
  return <ProductView key={id} product={product} similar={similar ?? []} />;
}
