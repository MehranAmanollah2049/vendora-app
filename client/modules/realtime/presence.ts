"use client";

import { useEffect, useEffectEvent, useSyncExternalStore } from "react";

import { afterSlideStarts } from "~/lib/page-slide";

import { listen } from "./client";

/** Which of the account's sessions have a tab open right now, and when each
 * one that left went away. */
export type LiveSessions = {
  online: ReadonlySet<string>;
  leftAt: ReadonlyMap<string, number>;
};

const EMPTY: LiveSessions = { online: new Set(), leftAt: new Map() };
let live = EMPTY;
const listeners = new Set<() => void>();

function set(next: LiveSessions) {
  live = next;
  for (const listener of listeners) listener();
}

const idOf = (data: unknown) => (data as { id?: unknown } | null)?.id;

/**
 * Joins the account's presence channel (PRD §8.1) while a tab is open, as
 * this session, so its other devices see it active; `onJoined` runs when
 * another device comes online (a new sign-in shows in the list). Without
 * Pusher keys nothing is live and the list shows "Last active".
 */
export function useJoinPresence(
  userId: string | undefined,
  onJoined?: () => void,
) {
  const joined = useEffectEvent(() => onJoined?.());
  useEffect(() => {
    if (!userId) return;
    const stop = listen(`presence-user-${userId}`, (event, data) => {
      if (event === "pusher:subscription_succeeded") {
        const members = (data as { members?: Record<string, unknown> } | null)
          ?.members;
        set({
          online: new Set(Object.keys(members ?? {})),
          leftAt: live.leftAt,
        });
      } else if (event === "pusher:member_added") {
        const id = idOf(data);
        if (typeof id !== "string") return;
        const leftAt = new Map(live.leftAt);
        leftAt.delete(id);
        set({ online: new Set(live.online).add(id), leftAt });
        joined();
      } else if (event === "pusher:member_removed") {
        const id = idOf(data);
        if (typeof id !== "string") return;
        const online = new Set(live.online);
        online.delete(id);
        set({ online, leftAt: new Map(live.leftAt).set(id, Date.now()) });
      }
    });
    return () => {
      stop();
      set(EMPTY);
    };
  }, [userId]);
}

const subscribe = (onStoreChange: () => void) => {
  // Socket events come by themselves, maybe as a page slide starts.
  const listener = () => afterSlideStarts(onStoreChange);
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** The live state of the account's sessions, for Profile's device list. */
export function useLiveSessions(): LiveSessions {
  return useSyncExternalStore(
    subscribe,
    () => live,
    () => EMPTY,
  );
}
