import { verification } from "~/lib/api-client";

import { useSecurity } from "./queries";

/** A minute's margin, so a check doesn't run out while a dialog is open. */
const MARGIN_MS = 60_000;

/**
 * Asks "Confirm it's you" before a dialog of checked actions opens (PRD §5),
 * so the check never opens over it. Resolves false when cancelled. Without
 * fresh security data it lets the server ask instead.
 */
export function useEnsureVerified() {
  const security = useSecurity().data;
  return async (): Promise<boolean> => {
    if (!security || !verification.ask) return true;
    const { methods, verifiedUntil } = security.verification;
    const fresh =
      !!verifiedUntil && Date.parse(verifiedUntil) - MARGIN_MS > Date.now();
    if (!methods.length || fresh) return true;
    return verification.ask(methods);
  };
}
