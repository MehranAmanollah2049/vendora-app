"use client";

import { FaceIdIcon } from "@hugeicons/core-free-icons";
import { startAuthentication } from "@simplewebauthn/browser";
import { useEffect } from "react";
import { toast } from "sonner";

import { Collapse } from "~/components/collapse";
import { useRouter } from "~/i18n/navigation";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { useT } from "~/i18n/use-t";

import { passkeySignInOptions } from "../api";
import { useFinishPasskeySignIn, usePasskeySignIn } from "../queries";
import { usePasskeyCeremony } from "../use-passkey-ceremony";
import { usePasskeySupport } from "../use-passkey-support";
import { useReturnTo } from "../use-return-to";
import { usePasskeyFailureText } from "./passkey-failure-text";

/**
 * "Sign in with a passkey" (board `AuthPasskey`): the device asks for the
 * face or fingerprint, no email or password. Hidden on devices that can't
 * (owner, 2026-12-25). The options are fetched ahead, so the tap opens the
 * prompt at once (iOS allows it only right after a tap). `autofill` also
 * offers the passkeys in the email field's suggestions; one button on the
 * page runs it.
 */
export function PasskeyButton({ autofill = false }: { autofill?: boolean }) {
  const router = useRouter();
  const returnTo = useReturnTo();
  const supported = usePasskeySupport();
  const fill = usePasskeySignIn();

  useEffect(() => {
    if (!autofill) return;
    void window.PublicKeyCredential?.isConditionalMediationAvailable?.().then(
      (ok) => {
        if (!ok) return;
        fill.mutateAsync(true).then(
          () => router.replace(returnTo),
          () => undefined,
        );
      },
    );
    // Once per page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autofill]);

  // The browser answers after the first paint: the button opens smoothly
  // instead of pushing the form (PRD §14.1). Options are fetched only where
  // passkeys work.
  return (
    <Collapse show={!!supported}>{supported && <SignInButton />}</Collapse>
  );
}

function SignInButton() {
  const t = useT("auth.passkey");
  const failureText = usePasskeyFailureText();
  const router = useRouter();
  const returnTo = useReturnTo();
  const finish = useFinishPasskeySignIn();
  const ceremony = usePasskeyCeremony({
    options: async () => (await passkeySignInOptions()).options,
    run: async (options) =>
      finish.mutateAsync(await startAuthentication({ optionsJSON: options })),
    onDone: () => router.replace(returnTo),
    auto: false,
  });
  const busy = ["loading", "wait", "ok"].includes(ceremony.step);

  // Cancelling is the person's own choice; any other failure says why.
  useEffect(() => {
    const why = ceremony.failure;
    if (ceremony.step === "fail" && why) toast.error(failureText(why));
    // When a failure is shown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ceremony.step, ceremony.failure]);

  return (
    <div className="pb-2.5">
      <Button
        type="button"
        variant="secondary"
        className="w-full"
        loading={busy}
        icon={<Icon icon={FaceIdIcon} size={18} />}
        onClick={() => !busy && ceremony.start()}
      >
        {t("signIn")}
      </Button>
    </div>
  );
}
