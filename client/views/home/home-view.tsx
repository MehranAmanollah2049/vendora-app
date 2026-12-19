"use client";

import { useT } from "~/i18n/use-t";
import { ApiError } from "~/lib/api-client";
import { useHealth } from "~/modules/health/queries";
import { HomeTopBar } from "~/widgets/phone-bars/home-top-bar";
import { PhoneFooter } from "~/widgets/site-footer/site-footer";

// shortcut: a status line in the real frame, until the Home phase (3A)
// builds the page.
export function HomeView() {
  const t = useT();
  const { data, error } = useHealth();
  // 503 is the server answering with the database down.
  const apiUp = data || (error instanceof ApiError && error.status === 503);
  const api = data || error ? (apiUp ? "up" : "down") : "…";
  const db = data?.db ?? (error ? "down" : "…");

  return (
    <>
      <HomeTopBar />
      <p className="m-auto p-4 text-lg">{t("health.status", { api, db })}</p>
      <PhoneFooter />
    </>
  );
}
