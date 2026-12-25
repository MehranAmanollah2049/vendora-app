"use client";

import { FaceIdIcon } from "@hugeicons/core-free-icons";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Collapse } from "~/components/collapse";
import { useRouter } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { ApiError } from "~/lib/api-client";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";

import { usePasskeySignIn } from "../queries";
import { useErrorText } from "../use-error-text";
import { usePasskeySupport } from "../use-passkey-support";
import { useReturnTo } from "../use-return-to";

/** Closed or cancelled on the device: nothing to say. */
const cancelled = (error: unknown) =>
  error instanceof Error &&
  (error.name === "NotAllowedError" || error.name === "AbortError");

/**
 * "Sign in with a passkey" (board `AuthPasskey`): the device asks for the
 * face or fingerprint, no email or password. Hidden on devices
 * that can't (owner, 2026-12-25). `autofill` also offers the passkeys in the
 * email field's suggestions; one button on the page runs it.
 */
export function PasskeyButton({ autofill = false }: { autofill?: boolean }) {
  const t = useT("auth.passkey");
  const errorText = useErrorText();
  const router = useRouter();
  const returnTo = useReturnTo();
  const supported = usePasskeySupport();
  const signIn = usePasskeySignIn();
  // The button's own wait: the field's autofill waits quietly for a pick.
  // Stays busy after a success, until the next page replaces this one.
  const [busy, setBusy] = useState(false);

  const run = async (fromField: boolean) => {
    if (!fromField) setBusy(true);
    try {
      await signIn.mutateAsync(fromField);
      setBusy(true);
      router.replace(returnTo);
    } catch (error) {
      if (!fromField) setBusy(false);
      if (cancelled(error) || fromField) return;
      toast.error(
        error instanceof ApiError && error.code === "PASSKEY_FAILED"
          ? t("signInFailed")
          : errorText(error),
      );
    }
  };

  useEffect(() => {
    if (!autofill) return;
    void window.PublicKeyCredential?.isConditionalMediationAvailable?.().then(
      (ok) => {
        if (ok) void run(true);
      },
    );
    // Once per page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autofill]);

  // The browser answers after the first paint: the button opens smoothly
  // instead of pushing the form (PRD §14.1).
  return (
    <Collapse show={!!supported}>
      <div className="pb-2.5">
        <Button
          type="button"
          variant="secondary"
          className="w-full"
          loading={busy}
          icon={<Icon icon={FaceIdIcon} size={18} />}
          onClick={() => !busy && void run(false)}
        >
          {t("signIn")}
        </Button>
      </div>
    </Collapse>
  );
}
