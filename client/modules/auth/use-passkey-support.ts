import { useEffect, useSyncExternalStore } from "react";

/** Whether this device checks a passkey itself (face or fingerprint), from
 * what the browser reports, never from the device's name:
 * `getClientCapabilities` (the newer standard: Safari 17.4+, Chrome 133+)
 * first, then `isUserVerifyingPlatformAuthenticatorAvailable`. */
async function detect(): Promise<boolean> {
  const pkc = window.PublicKeyCredential;
  if (!pkc) return false;
  try {
    const caps = await (
      pkc as unknown as {
        getClientCapabilities?: () => Promise<Record<string, boolean>>;
      }
    ).getClientCapabilities?.();
    if (
      caps?.passkeyPlatformAuthenticator ||
      caps?.userVerifyingPlatformAuthenticator
    )
      return true;
  } catch {
    // Not there yet: ask the older way.
  }
  return pkc.isUserVerifyingPlatformAuthenticatorAvailable().catch(() => false);
}

let supported: boolean | undefined;
let asked = false;
const listeners = new Set<() => void>();

function set(next: boolean) {
  supported = next;
  for (const listener of listeners) listener();
}

/** The device refused to make or use a passkey after all: every passkey
 * control hides or disables and the warning shows, with no error message
 * (owner, 2026-12-25). */
export function markPasskeysUnsupported() {
  set(false);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Whether this device can use passkeys (face or fingerprint). Where it
 * can't, passkey options are hidden or disabled with a warning (owner,
 * 2026-12-25). `undefined` until the browser answers. */
export function usePasskeySupport(): boolean | undefined {
  useEffect(() => {
    if (asked) return;
    asked = true;
    void detect().then((ok) => supported === undefined && set(ok));
  }, []);
  return useSyncExternalStore(
    subscribe,
    () => supported,
    () => undefined,
  );
}
