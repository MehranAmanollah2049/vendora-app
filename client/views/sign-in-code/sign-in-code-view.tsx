"use client";

import { Clock01Icon, Key01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { useSearchParams } from "next/navigation";
import { useLocale } from "next-intl";
import { Suspense, useEffect, useState } from "react";
import { toast } from "sonner";

import { CODE_LENGTH, CodeInput } from "~/components/code-input";
import { FieldError } from "~/components/field-error";
import { RollingText } from "~/components/rolling-text";
import { Swap } from "~/components/swap";
import { Link, useRouter } from "~/i18n/navigation";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { ApiError } from "~/lib/api-client";
import { localizeDigits } from "~/lib/numbers";
import { maskEmail } from "~/modules/auth/mask-email";
import {
  useCodeChallenge,
  useResendCode,
  useVerifyCode,
  useVerifyRecoveryCode,
} from "~/modules/auth/queries";
import { withReturnTo } from "~/modules/auth/return-to";
import type { Challenge } from "~/modules/auth/types";
import { useErrorText } from "~/modules/auth/use-error-text";
import { useReturnTo } from "~/modules/auth/use-return-to";
import { Button, buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "~/ui/tooltip";
import { AuthField } from "~/widgets/auth-shell/auth-field";
import { AuthNote } from "~/widgets/auth-shell/auth-note";
import { AuthNotice } from "~/widgets/auth-shell/auth-notice";
import { AuthScreen } from "~/widgets/auth-shell/auth-screen";
import { AuthLink } from "~/widgets/auth-shell/auth-switch";

const linkClass =
  "text-link hover:text-link-hover focus-visible:ring-ring rounded-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2";

/** How long the success check shows before the person is taken back. */
const DONE_MS = 1400;

const secondsUntil = (iso: string) =>
  Math.max(0, Math.ceil((Date.parse(iso) - Date.now()) / 1000));

/** Whole seconds until `iso`, ticking down to 0. */
function useSecondsUntil(iso: string): number {
  const [seconds, setSeconds] = useState(() => secondsUntil(iso));
  // A new time (after a resend) shows at once, not a tick later.
  const [shownFor, setShownFor] = useState(iso);
  if (shownFor !== iso) {
    setShownFor(iso);
    setSeconds(secondsUntil(iso));
  }
  useEffect(() => {
    const timer = setInterval(() => {
      const next = secondsUntil(iso);
      setSeconds(next);
      if (next === 0) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [iso]);
  return seconds;
}

function ResendCode({
  challenge,
  onResent,
  onExpired,
}: {
  challenge: Challenge;
  onResent: () => void;
  onExpired: () => void;
}) {
  const t = useT("auth.code");
  const locale = useLocale() as Locale;
  const errorText = useErrorText();
  const resend = useResendCode();
  const wait = useSecondsUntil(challenge.resendAvailableAt);

  if (challenge.resendsLeft === 0) return <span>{t("noResends")}</span>;
  if (wait > 0) {
    const time = `${Math.floor(wait / 60)}:${String(wait % 60).padStart(2, "0")}`;
    return (
      <span className="flex items-center gap-1.5">
        <Icon icon={Clock01Icon} size={15} />
        {t("resendIn")}
        <RollingText
          text={localizeDigits(time, locale)}
          className="font-price text-foreground font-bold"
        />
      </span>
    );
  }
  return (
    <button
      type="button"
      aria-busy={resend.isPending || undefined}
      onClick={() => {
        if (resend.isPending) return;
        resend.mutate(undefined, {
          onSuccess: () => {
            onResent();
            toast.success(t("resent"));
          },
          onError: (error) => {
            if (error instanceof ApiError && error.code === "CODE_EXPIRED") {
              onExpired();
            } else {
              toast.error(errorText(error));
            }
          },
        });
      }}
      className={`${linkClass} aria-busy:opacity-60`}
    >
      {t("resend")}
    </button>
  );
}

function CodeStep({
  challenge,
  formHref,
  recoveryHref,
  onDone,
  onExpired,
}: {
  challenge: Challenge;
  formHref: string;
  /** The recovery-code screen, on a `two_factor` challenge. */
  recoveryHref: string;
  onDone: () => void;
  onExpired: () => void;
}) {
  const t = useT("auth.code");
  const tt = useT("auth.twoFactor");
  const app = challenge.purpose === "two_factor";
  const errorText = useErrorText();
  const verify = useVerifyCode();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();
  const [wrongCodes, setWrongCodes] = useState(0);
  const complete = code.length === CODE_LENGTH;

  const submit = () => {
    if (!complete || verify.isPending) return;
    verify.mutate(code, {
      onSuccess: onDone,
      onError: (err) => {
        const errorCode = err instanceof ApiError ? err.code : undefined;
        if (errorCode === "CODE_INVALID") {
          const left = Number((err as ApiError).details?.attemptsLeft ?? 0);
          setCode("");
          setWrongCodes((n) => n + 1);
          setError(t("wrong", { left }));
        } else if (
          errorCode === "CODE_EXPIRED" ||
          // The account was deactivated between the two steps.
          errorCode === "INVALID_CREDENTIALS"
        ) {
          onExpired();
        } else {
          toast.error(errorText(err));
        }
      },
    });
  };

  return (
    <AuthScreen
      backHref={formHref}
      title={app ? tt("title") : t("title")}
      lead={
        app ? (
          tt.rich("lead", {
            b: (chunks) => (
              <span className="text-foreground font-semibold">{chunks}</span>
            ),
            email: () => <bdi dir="ltr">{maskEmail(challenge.email)}</bdi>,
          })
        ) : (
          <>
            {t.rich("lead", {
              email: () => (
                <bdi dir="ltr" className="text-foreground font-semibold">
                  {maskEmail(challenge.email)}
                </bdi>
              ),
            })}{" "}
            <Link href={formHref} className={linkClass}>
              {t("changeEmail")}
            </Link>
          </>
        )
      }
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      actions={
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="submit"
                size="lg"
                loading={verify.isPending}
                disabled={!complete}
                className="w-full"
              />
            }
          >
            {t("submit")}
          </TooltipTrigger>
          {!complete && <TooltipContent>{t("incomplete")}</TooltipContent>}
        </Tooltip>
      }
    >
      <div className="flex flex-col gap-4">
        <div>
          <CodeInput
            label={t("label")}
            value={code}
            onChange={(next) => {
              setCode(next);
              setError(undefined);
            }}
            readOnly={verify.isPending}
            invalid={!!error}
            shake={wrongCodes}
            describedBy={error ? "code-error" : undefined}
          />
          <FieldError id="code-error" message={error} />
        </div>
        <div className="text-muted-foreground flex min-h-5 items-center justify-between gap-2 text-[13px]">
          {app ? (
            <>
              <Link href={recoveryHref} className={linkClass}>
                {tt("useRecovery")}
              </Link>
              <span className="text-faint">{tt("every30")}</span>
            </>
          ) : (
            <>
              <ResendCode
                challenge={challenge}
                onResent={() => {
                  setCode("");
                  setError(undefined);
                }}
                onExpired={onExpired}
              />
              <span className="text-faint">{t("expiresIn")}</span>
            </>
          )}
        </div>
      </div>
      <AuthNote>{app ? tt("lost") : t("spam")}</AuthNote>
    </AuthScreen>
  );
}

/** A recovery code instead of the app's (board `AuthRecoveryCode`). */
function RecoveryStep({
  codeHref,
  onDone,
  onExpired,
}: {
  codeHref: string;
  onDone: () => void;
  onExpired: () => void;
}) {
  const t = useT("auth.twoFactor");
  const tc = useT("auth.code");
  const errorText = useErrorText();
  const verify = useVerifyRecoveryCode();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string>();

  return (
    <AuthScreen
      backHref={codeHref}
      title={t("recoveryTitle")}
      lead={t("recoveryLead")}
      onSubmit={(event) => {
        event.preventDefault();
        if (verify.isPending) return;
        if (!value.trim()) return setError(t("recoveryMissing"));
        verify.mutate(value.trim(), {
          onSuccess: onDone,
          onError: (err) => {
            const errorCode = err instanceof ApiError ? err.code : undefined;
            if (errorCode === "CODE_INVALID") {
              const left = Number((err as ApiError).details?.attemptsLeft ?? 0);
              setError(t("recoveryWrong", { left }));
            } else if (
              errorCode === "CODE_EXPIRED" ||
              errorCode === "INVALID_CREDENTIALS"
            ) {
              onExpired();
            } else toast.error(errorText(err));
          },
        });
      }}
      actions={
        <Button
          type="submit"
          size="lg"
          loading={verify.isPending}
          className="w-full"
        >
          {tc("submit")}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <AuthField
          label={t("recoveryLabel")}
          icon={Key01Icon}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          dir="ltr"
          placeholder="xxxxx-xxxxx"
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setError(undefined);
          }}
          error={error}
        />
        <Link href={codeHref} className={`${linkClass} self-start text-[13px]`}>
          {t("useApp")}
        </Link>
      </div>
      <AuthNote>{t("recoveryNote")}</AuthNote>
    </AuthScreen>
  );
}

/** Signed in: the green check, then back to where they were. */
function DoneStep({ returnTo, isNew }: { returnTo: string; isNew: boolean }) {
  const t = useT("auth.done");
  const router = useRouter();
  useEffect(() => {
    const timer = setTimeout(() => router.replace(returnTo), DONE_MS);
    return () => clearTimeout(timer);
  }, [router, returnTo]);

  return (
    <AuthNotice
      icon={Tick02Icon}
      tone="done"
      title={t(isNew ? "welcome" : "title")}
      lead={t("lead")}
    >
      <AuthLink href={returnTo} className="text-sm">
        {t("continue")}
      </AuthLink>
    </AuthNotice>
  );
}

/** The code screen's shape while the challenge loads. */
function CodeSkeleton() {
  return (
    <div className="flex flex-1 flex-col gap-6 max-lg:mx-auto max-lg:w-full max-lg:max-w-[480px] max-lg:px-4 max-lg:pt-2">
      <Skeleton className="size-9 rounded-lg" />
      <div className="flex flex-col gap-3">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-4 w-full" />
      </div>
      <div className="grid grid-cols-6 gap-2">
        {Array.from({ length: CODE_LENGTH }, (_, i) => (
          <Skeleton key={i} className="h-[58px] rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-[62px] w-full rounded-xl" />
      <Skeleton className="h-12 w-full rounded-lg max-lg:mt-auto max-lg:mb-4" />
    </div>
  );
}

/**
 * `/sign-in-code` (boards `AuthCode`, `MobileAuthCode`): the second step of a
 * password sign-in or a sign-up. Reads the challenge behind the cookie, so a
 * reload keeps it; without one, back to `/login`. A `two_factor` challenge asks
 * for the authenticator app's code, or (`?step=recovery`) a recovery code.
 */
export function SignInCodeView() {
  // `?step` is read on the client; the static page starts on the skeleton,
  // as it does while the challenge loads.
  return (
    <Suspense fallback={<CodeSkeleton />}>
      <CodeView />
    </Suspense>
  );
}

function CodeView() {
  const t = useT("auth");
  const errorText = useErrorText();
  const router = useRouter();
  const returnTo = useReturnTo();
  const challenge = useCodeChallenge();
  const isNew = challenge.data?.purpose === "sign_up";
  const formHref = withReturnTo(isNew ? "/signup" : "/login", returnTo);
  const codeHref = withReturnTo("/sign-in-code", returnTo);
  const recoveryHref = `${codeHref}${codeHref.includes("?") ? "&" : "?"}step=recovery`;
  const recovery =
    useSearchParams().get("step") === "recovery" &&
    challenge.data?.purpose === "two_factor";
  const [outcome, setOutcome] = useState<"done" | "expired">();

  const missing =
    challenge.error instanceof ApiError && challenge.error.status === 404;
  useEffect(() => {
    if (missing && !outcome) router.replace(formHref);
  }, [missing, outcome, formHref, router]);

  const content = () => {
    if (outcome === "done")
      return <DoneStep returnTo={returnTo} isNew={isNew} />;
    if (outcome === "expired") {
      return (
        <AuthScreen
          backHref={formHref}
          title={t("expired.title")}
          lead={t(isNew ? "expired.signUpLead" : "expired.lead")}
          actions={
            <Link
              href={formHref}
              className={buttonVariants({ size: "lg", className: "w-full" })}
            >
              <Ripple />
              {t(isNew ? "expired.signUpAgain" : "expired.again")}
            </Link>
          }
        />
      );
    }
    if (challenge.data && !missing && recovery) {
      return (
        <RecoveryStep
          codeHref={codeHref}
          onDone={() => setOutcome("done")}
          onExpired={() => setOutcome("expired")}
        />
      );
    }
    if (challenge.data && !missing) {
      return (
        <CodeStep
          recoveryHref={recoveryHref}
          challenge={challenge.data}
          formHref={formHref}
          onDone={() => setOutcome("done")}
          onExpired={() => setOutcome("expired")}
        />
      );
    }
    if (challenge.error && !missing) {
      return (
        <AuthScreen
          backHref={formHref}
          title={t("code.loadFailed")}
          lead={errorText(challenge.error)}
          onSubmit={(event) => {
            event.preventDefault();
            void challenge.refetch();
          }}
          actions={
            <Button
              type="submit"
              size="lg"
              loading={challenge.isFetching}
              className="w-full"
            >
              {t("code.retry")}
            </Button>
          }
        />
      );
    }
    return <CodeSkeleton />;
  };
  const loading = !outcome && (missing || challenge.isPending);
  return (
    <Swap
      id={loading ? "loading" : recovery ? "recovery" : "ready"}
      className="flex min-h-0 flex-1 flex-col"
    >
      {content()}
    </Swap>
  );
}
