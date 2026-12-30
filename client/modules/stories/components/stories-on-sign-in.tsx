"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useEffect } from "react";

import { useMe } from "~/modules/auth/queries";
import {
  forgetStories,
  mineQuery,
  ownQuery,
  useCanPost,
} from "~/modules/stories/queries";

/** Asks for what the stories row waits on as soon as the person is known,
 * on every page: on sign-in during the check mark, before the page they land
 * on renders, and on any other page before they go home, so the row always
 * opens with the page (owner, 2026-12-30). Cached, so the row never asks twice.
 * Signed out, it forgets what this browser kept of them. */
export function StoriesOnSignIn() {
  const client = useQueryClient();
  const locale = useLocale();
  const canPost = useCanPost();
  const { data: me } = useMe();
  const id = me?.id;
  const out = me === null;
  useEffect(() => {
    if (out) forgetStories();
  }, [out]);
  useEffect(() => {
    if (!id) return;
    void client.prefetchQuery(mineQuery);
    if (canPost) void client.prefetchQuery(ownQuery(locale));
  }, [client, id, canPost, locale]);
  return null;
}
