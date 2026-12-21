"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";

import { Swap } from "~/components/swap";
import { readCookie } from "~/lib/api-client";

import { useMe } from "../queries";
import type { User } from "../types";

const subscribe = () => () => undefined;

/**
 * What differs for guests and signed-in people. The session cookie decides, so
 * nobody waits for the profile: `member` gets `undefined` until it arrives, and
 * shows everything that doesn't need it (owner, 2026-12-19). The static HTML
 * holds both versions, and CSS shows the right one. Signing in or out
 * crossfades. `className` lays out the parts.
 */
export function ByViewer({
  guest = null,
  member,
  className,
}: {
  guest?: ReactNode;
  member: (user: User | undefined) => ReactNode;
  className?: string;
}) {
  const me = useMe();
  // `null` on the server and while hydrating: unknown.
  const session = useSyncExternalStore<boolean | null>(
    subscribe,
    () => readCookie("csrf_token") !== undefined,
    () => null,
  );
  // A part streamed in late hydrates when the profile may be here already: it
  // still has to match its HTML first.
  const user = session === null ? undefined : me.data;
  const signedIn = user === undefined ? session : user !== null;

  // Leaving "unknown" changes nothing on screen, so it must not crossfade.
  const [shown, setShown] = useState({ signedIn, swaps: 0 });
  if (signedIn !== shown.signedIn) {
    setShown({
      signedIn,
      swaps: shown.swaps + (shown.signedIn === null ? 0 : 1),
    });
  }

  const unknown = signedIn === null;
  return (
    <Swap id={shown.swaps} className={className}>
      {signedIn !== true && (
        <div
          key="guest"
          className="contents"
          data-viewer={unknown ? "guest" : undefined}
        >
          {guest}
        </div>
      )}
      {signedIn !== false && (
        <div
          key="member"
          className="contents"
          data-viewer={unknown ? "member" : undefined}
        >
          {member(user ?? undefined)}
        </div>
      )}
    </Swap>
  );
}
