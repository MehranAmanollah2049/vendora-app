import { useEffect, useState } from "react";

let known: Promise<boolean> | undefined;

/** Whether this device checks a passkey itself (face, fingerprint or screen
 * lock). Where it can't, passkey options are hidden (owner, 2026-12-25).
 * `undefined` until the browser answers. */
export function usePasskeySupport(): boolean | undefined {
  const [supported, setSupported] = useState<boolean>();
  useEffect(() => {
    let live = true;
    known ??=
      window.PublicKeyCredential?.isUserVerifyingPlatformAuthenticatorAvailable?.().catch(
        () => false,
      ) ?? Promise.resolve(false);
    void known.then((ok) => live && setSupported(ok));
    return () => {
      live = false;
    };
  }, []);
  return supported;
}
