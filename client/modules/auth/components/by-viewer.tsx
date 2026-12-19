"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";

import { Swap } from "~/components/swap";
import { readCookie } from "~/lib/api-client";

import { useMe } from "../queries";
import type { User } from "../types";

const subscribe = () => () => undefined;

type Phase = "unknown" | "guest" | "loading" | "member";

/**
 * What differs for guests and signed-in people. Guests never wait: without a
 * session cookie they get `guest` at once. `loading` shows only to someone
 * signed in, until their profile arrives, then crossfades into `member`: by
 * default nothing, and the space glides open, never a skeleton (owner,
 * 2026-12-19)
 * (without one, `loading` simply stays). The static HTML holds both, and CSS
 * shows the right one. `className` lays out the parts.
 */
export function ByViewer({
  guest = null,
  loading = null,
  member,
  className,
}: {
  guest?: ReactNode;
  loading?: ReactNode;
  member?: (user: User) => ReactNode;
  className?: string;
}) {
  const me = useMe();
  // `null` on the server and while hydrating: unknown.
  const session = useSyncExternalStore<boolean | null>(
    subscribe,
    () => readCookie("csrf_token") !== undefined,
    () => null,
  );
  let phase: Phase;
  if (me.data) phase = member ? "member" : "loading";
  else if (me.isPending && session === null) phase = "unknown";
  else phase = me.isPending && session ? "loading" : "guest";

  // Leaving "unknown" changes nothing on screen, so it must not crossfade.
  const [shown, setShown] = useState({ phase, swaps: 0 });
  if (phase !== shown.phase) {
    setShown({
      phase,
      swaps: shown.swaps + (shown.phase === "unknown" ? 0 : 1),
    });
  }

  let content: ReactNode;
  if (phase === "unknown") {
    content = (
      <>
        <div className="contents" data-viewer="guest">
          {guest}
        </div>
        <div className="contents" data-viewer="member">
          {loading}
        </div>
      </>
    );
  } else if (phase === "guest") content = guest;
  else content = me.data && member ? member(me.data) : loading;

  return (
    <Swap id={shown.swaps} className={className}>
      {content}
    </Swap>
  );
}
