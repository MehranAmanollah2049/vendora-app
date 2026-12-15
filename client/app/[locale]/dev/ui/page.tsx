import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";

import { DevUiView } from "~/views/dev-ui/dev-ui-view";

// Dev only (task 0E.5): a 404 in production builds.
export default async function DevUiPage({
  params,
}: PageProps<"/[locale]/dev/ui">) {
  if (process.env.NODE_ENV === "production") notFound();
  const { locale } = await params;
  setRequestLocale(locale);
  return <DevUiView />;
}
