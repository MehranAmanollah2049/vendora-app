"use client";

import { startAuthentication } from "@simplewebauthn/browser";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { CODE_LENGTH, CodeInput } from "~/components/code-input";
import { FieldError } from "~/components/field-error";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { Swap } from "~/components/swap";
import { useT } from "~/i18n/use-t";
import { ApiError, verification } from "~/lib/api-client";
import { Button } from "~/ui/button";
import { Input } from "~/ui/input";
import { Skeleton } from "~/ui/skeleton";

import {
  sendVerifyEmail,
  verifyPasskeyOptions,
  verifyWithCode,
  verifyWithPasskey,
  verifyWithRecoveryCode,
} from "../api";
import { maskEmail } from "../mask-email";
import { authKeys } from "../queries";
import type { VerifyMethod } from "../types";
import { useErrorText } from "../use-error-text";
import { usePasskeySupport } from "../use-passkey-support";
import { PasskeyPrompt, type PasskeyState } from "./passkey-prompt";

const linkClass =
  "text-link hover:text-link-hover focus-visible:ring-ring rounded-sm text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2";

/** How long the green check shows before the dialog closes. */
const DONE_MS = 650;

type Ask = { methods: VerifyMethod[]; resolve: (ok: boolean) => void };

/**
 * "Confirm it's you" (PRD §5, boards `VerifySheet`, `VerifySheetCode`):
 * mounted once, it answers `verification.ask`, so any checked request
 * (checkout, a deposit, a profile change) opens it and is sent again after.
 */
export function VerifyProvider() {
  const [ask, setAsk] = useState<Ask>();
  const [open, setOpen] = useState(false);
  const resolver = useRef<Ask["resolve"]>(undefined);

  useEffect(() => {
    verification.ask = (methods) =>
      new Promise<boolean>((resolve) => {
        resolver.current?.(false);
        resolver.current = resolve;
        setAsk({ methods: methods as VerifyMethod[], resolve });
        setOpen(true);
      });
    return () => {
      verification.ask = undefined;
    };
  }, []);

  const finish = (ok: boolean) => {
    resolver.current?.(ok);
    resolver.current = undefined;
    setOpen(false);
  };

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(next) => !next && finish(false)}
      onOpenChangeComplete={(isOpen) => !isOpen && setAsk(undefined)}
    >
      <ResponsiveDialogContent className="sm:max-w-[400px]">
        {ask && <VerifyContent methods={ask.methods} onDone={finish} />}
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

function VerifyContent({
  methods,
  onDone,
}: {
  methods: VerifyMethod[];
  onDone: (ok: boolean) => void;
}) {
  const t = useT("auth.verify");
  const supported = usePasskeySupport();
  const queryClient = useQueryClient();
  // A device that can't check a passkey never offers one (owner, 2026-12-25).
  const offered = methods.filter((m) => m !== "passkey" || supported);
  const [chosen, setChosen] = useState<VerifyMethod>();
  const waiting = supported === undefined && methods.includes("passkey");
  const mode = waiting ? undefined : (chosen ?? offered[0]);

  const others = offered.length > 1 && (
    <div className="flex flex-col items-start gap-2.5 pt-1">
      {offered
        .filter((m) => m !== mode)
        .map((m) => (
          <button
            key={m}
            type="button"
            className={linkClass}
            onClick={() => setChosen(m)}
          >
            {t(`use.${m}`)}
          </button>
        ))}
    </div>
  );

  const passed = () => {
    void queryClient.invalidateQueries({ queryKey: authKeys.security() });
    onDone(true);
  };

  return (
    <>
      <ResponsiveDialogHeader title={t("title")} />
      <Swap id={mode ?? "loading"} className="flex min-h-0 flex-col">
        {mode === "passkey" ? (
          <PasskeyStep onPassed={passed} others={others} />
        ) : mode === "recovery" ? (
          <RecoveryStep onPassed={passed} others={others} />
        ) : mode === "app" || mode === "email" ? (
          <CodeStep
            email={mode === "email"}
            onPassed={passed}
            others={others}
          />
        ) : (
          <ResponsiveDialogBody>
            <Skeleton className="h-4 w-full" />
            <Skeleton className="mx-auto size-[104px] rounded-[30px]" />
          </ResponsiveDialogBody>
        )}
      </Swap>
    </>
  );
}

function Lead() {
  const t = useT("auth.verify");
  return (
    <p className="text-muted-foreground text-sm leading-[1.55]">{t("lead")}</p>
  );
}

/** Starts by itself: the person only answers the device's own prompt. */
type StepProps = { onPassed: () => void; others: ReactNode };

function PasskeyStep({ onPassed, others }: StepProps) {
  const t = useT("auth.verify");
  const [state, setState] = useState<PasskeyState>("wait");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const { options } = await verifyPasskeyOptions();
        await verifyWithPasskey(
          await startAuthentication({ optionsJSON: options }),
        );
        if (!live) return;
        setState("ok");
        setTimeout(onPassed, DONE_MS);
      } catch {
        // Cancelled on the device, or a passkey the server refused.
        if (live) setState("fail");
      }
    })();
    return () => {
      live = false;
    };
    // A new attempt only on "Try again".
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  return (
    <ResponsiveDialogBody>
      <Lead />
      <PasskeyPrompt
        state={state}
        title={t("passkeyTitle")}
        text={t("passkeyLine")}
        onRetry={() => {
          setState("wait");
          setAttempt((n) => n + 1);
        }}
      />
      {others}
    </ResponsiveDialogBody>
  );
}

/** The authenticator app's code, or (`email`) one emailed for the check. */
function CodeStep({ email, onPassed, others }: StepProps & { email: boolean }) {
  const t = useT("auth.verify");
  const errorText = useErrorText();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();
  const [wrong, setWrong] = useState(0);
  const [sentTo, setSentTo] = useState<string>();
  const verify = useMutation({ mutationFn: verifyWithCode });
  const send = useMutation({ mutationFn: sendVerifyEmail });
  const complete = code.length === CODE_LENGTH;

  useEffect(() => {
    if (!email) return;
    send.mutate(undefined, {
      onSuccess: ({ challenge }) => setSentTo(challenge.email),
      onError: (err) => toast.error(errorText(err)),
    });
    // Once, when this way is picked.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [email]);

  const submit = () => {
    if (!complete || verify.isPending) return;
    verify.mutate(code, {
      onSuccess: onPassed,
      onError: (err) => {
        if (err instanceof ApiError && err.status === 422) {
          setCode("");
          setWrong((n) => n + 1);
          setError(t("wrong"));
        } else toast.error(errorText(err));
      },
    });
  };

  return (
    <form
      noValidate
      className="contents"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <ResponsiveDialogBody>
        <Lead />
        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold">
            {t(email ? "emailLabel" : "appLabel")}
          </span>
          {email && (
            <span className="text-muted-foreground text-[13px]">
              {sentTo ? (
                t.rich("emailSent", {
                  email: () => (
                    <bdi dir="ltr" className="text-foreground font-medium">
                      {maskEmail(sentTo)}
                    </bdi>
                  ),
                })
              ) : (
                <Skeleton className="h-4 w-48" />
              )}
            </span>
          )}
          <div>
            <CodeInput
              label={t(email ? "emailLabel" : "appLabel")}
              value={code}
              onChange={(next) => {
                setCode(next);
                setError(undefined);
              }}
              readOnly={verify.isPending}
              invalid={!!error}
              shake={wrong}
              describedBy={error ? "verify-code-error" : undefined}
              compact
            />
          </div>
          <FieldError id="verify-code-error" message={error} />
        </div>
        {others}
      </ResponsiveDialogBody>
      <ResponsiveDialogFooter>
        <Button
          type="submit"
          size="lg"
          disabled={!complete}
          loading={verify.isPending}
        >
          {t("confirm")}
        </Button>
      </ResponsiveDialogFooter>
    </form>
  );
}

function RecoveryStep({ onPassed, others }: StepProps) {
  const t = useT("auth.verify");
  const errorText = useErrorText();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string>();
  const verify = useMutation({ mutationFn: verifyWithRecoveryCode });
  const filled = !!value.trim();

  return (
    <form
      noValidate
      className="contents"
      onSubmit={(event) => {
        event.preventDefault();
        if (!filled || verify.isPending) return;
        verify.mutate(value.trim(), {
          onSuccess: onPassed,
          onError: (err) => {
            if (err instanceof ApiError && err.status === 422) {
              setError(t("recoveryWrong"));
            } else toast.error(errorText(err));
          },
        });
      }}
    >
      <ResponsiveDialogBody>
        <Lead />
        <div className="flex flex-col">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold">{t("recoveryLabel")}</span>
            <Input
              value={value}
              onChange={(event) => {
                setValue(event.target.value);
                setError(undefined);
              }}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="xxxxx-xxxxx"
              dir="ltr"
              aria-invalid={!!error}
              aria-describedby="verify-recovery-error"
            />
          </label>
          <FieldError id="verify-recovery-error" message={error} />
          {!error && (
            <span className="text-faint mt-1.5 text-[13px] leading-[1.45]">
              {t("recoveryHint")}
            </span>
          )}
        </div>
        {others}
      </ResponsiveDialogBody>
      <ResponsiveDialogFooter>
        <Button
          type="submit"
          size="lg"
          disabled={!filled}
          loading={verify.isPending}
        >
          {t("confirm")}
        </Button>
      </ResponsiveDialogFooter>
    </form>
  );
}
