"use client";

import { useEffect } from "react";

import { useRouter } from "./navigation";

type Router = ReturnType<typeof useRouter>;
let current: Router | null = null;

/** Mounted once, in the locale layout: hands its router to `router`. */
export function RouterBridge() {
  const next = useRouter();
  useEffect(() => {
    current = next;
  }, [next]);
  return null;
}

/** The locale-aware router for event handlers, without the hook. Next's
 * `useRouter` re-renders its caller on every URL change (it reads the layout
 * router), so a page of hearts or vote buttons would all re-render when a
 * story opens or a filter changes (owner: best performance). Buttons that
 * use it are disabled until React runs, by which time the bridge is up. */
export const router = {
  push: (...args: Parameters<Router["push"]>) => current?.push(...args),
};
