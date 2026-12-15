"use client";

import { useTranslations } from "next-intl";

import { ApiError } from "~/lib/api-client";
import { useHealth } from "~/modules/health/queries";

// shortcut: a status line until the Home phase builds the real page.
export function HomeView() {
  const t = useTranslations("health");
  const { data, error } = useHealth();
  // 503 is the server answering with the database down.
  const apiUp = data || (error instanceof ApiError && error.status === 503);
  const api = data || error ? (apiUp ? "up" : "down") : "…";
  const db = data?.db ?? (error ? "down" : "…");

  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <p className="text-lg">{t("status", { api, db })}</p>
    </main>
  );
}
