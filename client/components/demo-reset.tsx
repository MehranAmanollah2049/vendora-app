"use client";

import { useEffect } from "react";

import { api } from "~/lib/api-client";

const KEY = "vendora:demo-reset";

/** Forgets everything this browser kept from before the demo's last reset
 * (owner, 2026-12-29): watched and liked stories, cart, compare, searches,
 * the chosen place. Not the CSRF cookie: it may belong to a session started
 * since, and the server ends the old one anyway. A first visit only notes
 * the reset. Returns whether anything was forgotten. */
export function forgetBefore(resetAt: string): boolean {
  const known = localStorage.getItem(KEY);
  if (known === resetAt) return false;
  if (known !== null) {
    localStorage.clear();
    sessionStorage.clear();
    for (const part of document.cookie.split(";")) {
      const name = part.split("=")[0]!.trim();
      if (!name || name.includes("csrf")) continue;
      // `__Host-` cookies are only removed the way they were set.
      const secure = name.startsWith("__Host-") ? "; secure" : "";
      document.cookie = `${name}=; path=/; max-age=0${secure}`;
    }
  }
  localStorage.setItem(KEY, resetAt);
  sessionStorage.setItem(KEY, "checked");
  return known !== null;
}

/** Asks once per visit when the demo was last reset (`GET /demo`); after a
 * reset, the page starts again from nothing. */
export function DemoReset() {
  useEffect(() => {
    if (sessionStorage.getItem(KEY)) return;
    api
      .get<{ resetAt: string | null }>("/demo")
      .then(({ resetAt }) => {
        sessionStorage.setItem(KEY, "checked");
        if (resetAt && forgetBefore(resetAt)) window.location.reload();
      })
      // Asked again on the next visit.
      .catch(() => {});
  }, []);
  return null;
}
