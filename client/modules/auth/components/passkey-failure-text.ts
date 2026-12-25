import { useT } from "~/i18n/use-t";

import type { PasskeyFailure } from "../use-passkey-ceremony";

/** A passkey failure in words: what happened and what to do. */
export function usePasskeyFailureText() {
  const t = useT("auth.passkey.errors");
  return (failure: PasskeyFailure | undefined): string => {
    if (!failure) return t("generic");
    if (failure.key === "rate") return t("rate", { minutes: failure.minutes });
    return t(failure.key);
  };
}
