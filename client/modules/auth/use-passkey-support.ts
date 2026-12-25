import { useEffect, useState } from "react";

let known: Promise<boolean> | undefined;

/** iPhones and iPads all have Face ID or Touch ID. */
const IOS = /iPhone|iPad|iPod/;

/** Whether this device checks a passkey itself (face or fingerprint).
 * `getClientCapabilities` (Safari 17.4+, Chrome 133+) answers best; the older
 * `isUserVerifyingPlatformAuthenticatorAvailable` can say no on an iPhone
 * with Face ID, so iOS with WebAuthn counts as yes either way. */
async function detect(): Promise<boolean> {
  const pkc = window.PublicKeyCredential;
  if (!pkc) return false;
  const ios =
    IOS.test(navigator.userAgent) ||
    // iPadOS asks for desktop pages and says "Macintosh".
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  if (ios) return true;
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

/** Whether this device can use passkeys (face or fingerprint). Where it
 * can't, passkey options are hidden (owner, 2026-12-25). `undefined` until
 * the browser answers. */
export function usePasskeySupport(): boolean | undefined {
  const [supported, setSupported] = useState<boolean>();
  useEffect(() => {
    let live = true;
    known ??= detect();
    void known.then((ok) => live && setSupported(ok));
    return () => {
      live = false;
    };
  }, []);
  return supported;
}
