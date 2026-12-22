import { setRequestLocale } from "next-intl/server";

import { ProfileView } from "~/views/account/profile-view";

export default async function AccountProfilePage({
  params,
}: PageProps<"/[locale]/account/profile">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <ProfileView />;
}
