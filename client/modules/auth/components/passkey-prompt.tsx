"use client";

import { FaceIdIcon, Tick02Icon } from "@hugeicons/core-free-icons";

import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";

import type { CeremonyStep, PasskeyFailure } from "../use-passkey-ceremony";
import { usePasskeyFailureText } from "./passkey-failure-text";

/**
 * The passkey moment (boards `VerifySheet`, `AccountAddPasskey`): the
 * device's own face or fingerprint prompt starts by itself where it may.
 * Where it waits for a tap (iOS) or was cancelled, one button opens it; a
 * failure says why. The one centered block of these dialogs (owner,
 * 2026-12-25).
 */
export function PasskeyPrompt({
  step,
  failure,
  title,
  text,
  cancelledText,
  onStart,
}: {
  step: CeremonyStep;
  failure: PasskeyFailure | undefined;
  /** While the device asks. */
  title: string;
  text: string;
  /** In place of the shared "cancelled" line. */
  cancelledText?: string;
  onStart: () => void;
}) {
  const t = useT("auth.passkey");
  const failureText = usePasskeyFailureText();
  const asking = step === "wait" || step === "loading";
  return (
    <div className="flex flex-col items-center gap-1.5 pt-3 pb-1.5 text-center">
      <div
        aria-hidden
        className={cn(
          "relative mb-3 grid size-[104px] place-items-center rounded-[30px] transition-colors duration-300",
          step === "ok"
            ? "bg-ok/10 text-ok"
            : asking
              ? "passkey-wait bg-brand-soft text-brand"
              : "bg-muted text-foreground",
        )}
      >
        <Icon icon={step === "ok" ? Tick02Icon : FaceIdIcon} size={52} />
      </div>
      <p role="status" className="font-display text-[17px] font-bold">
        {step === "ok"
          ? t("done")
          : step === "fail"
            ? t("failed")
            : step === "tap"
              ? t("tapTitle")
              : title}
      </p>
      <p className="text-muted-foreground max-w-[320px] text-[13px] leading-[1.45]">
        {step === "fail" || (step === "tap" && failure)
          ? failure?.key === "cancelled" && cancelledText
            ? cancelledText
            : failureText(failure)
          : step === "tap"
            ? t("tapLine")
            : text}
      </p>
      {(step === "tap" || step === "fail") && (
        <Button
          variant={step === "tap" ? "primary" : "secondary"}
          size="sm"
          className="mt-3"
          icon={<Icon icon={FaceIdIcon} size={16} />}
          onClick={onStart}
        >
          {step === "tap" ? t("continue") : t("retry")}
        </Button>
      )}
    </div>
  );
}
