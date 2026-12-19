"use client";

import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { ApiError } from "~/lib/api-client";
import { useMe, useSignOut } from "~/modules/auth/queries";
import { useHealth } from "~/modules/health/queries";
import { Button, buttonVariants } from "~/ui/button";

// shortcut: a status line and who is signed in, until the shell (2A) and the
// Home phase build the real page.
export function HomeView() {
  const t = useT();
  const { data, error } = useHealth();
  const me = useMe();
  const signOut = useSignOut();
  // 503 is the server answering with the database down.
  const apiUp = data || (error instanceof ApiError && error.status === 503);
  const api = data || error ? (apiUp ? "up" : "down") : "…";
  const db = data?.db ?? (error ? "down" : "…");

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-4">
      <p className="text-lg">{t("health.status", { api, db })}</p>
      {me.data && (
        <>
          <p>{t("home.signedIn", { name: me.data.name })}</p>
          <Button
            variant="secondary"
            loading={signOut.isPending}
            onClick={() => signOut.mutate()}
          >
            {t("home.signOut")}
          </Button>
        </>
      )}
      {me.data === null && (
        <Link href="/login" className={buttonVariants()}>
          {t("home.signIn")}
        </Link>
      )}
    </main>
  );
}
