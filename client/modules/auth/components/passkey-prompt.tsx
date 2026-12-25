"use client";

import { FaceIdIcon, Tick02Icon } from "@hugeicons/core-free-icons";

import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";

/** `wait`: the device is asking; `ok`: done; `fail`: cancelled or refused. */
export type PasskeyState = "wait" | "ok" | "fail";

/**
 * The passkey moment (boards `VerifySheet`, `AccountAddPasskey`): the device's
 * own face or fingerprint prompt starts by itself, so there is
 * no button to press, only "Try again" after a failure. The one centered
 * block of these dialogs (owner, 2026-12-25).
 */
export function PasskeyPrompt({
  state,
  title,
  text,
  onRetry,
}: {
  state: PasskeyState;
  title: string;
  text: string;
  onRetry: () => void;
}) {
  const t = useT("auth.passkey");
  return (
    <div className="flex flex-col items-center gap-1.5 pt-3 pb-1.5 text-center">
      <div
        aria-hidden
        className={cn(
          "relative mb-3 grid size-[104px] place-items-center rounded-[30px] transition-colors duration-300",
          state === "ok"
            ? "bg-ok/10 text-ok"
            : state === "wait"
              ? "passkey-wait bg-brand-soft text-brand"
              : "bg-muted text-foreground",
        )}
      >
        <Icon icon={state === "ok" ? Tick02Icon : FaceIdIcon} size={52} />
      </div>
      <p role="status" className="font-display text-[17px] font-bold">
        {state === "ok" ? t("done") : state === "fail" ? t("failed") : title}
      </p>
      <p className="text-muted-foreground max-w-[320px] text-[13px] leading-[1.45]">
        {state === "fail" ? t("failedLine") : text}
      </p>
      {state === "fail" && (
        <Button
          variant="secondary"
          size="sm"
          className="mt-3"
          onClick={onRetry}
        >
          {t("retry")}
        </Button>
      )}
    </div>
  );
}
