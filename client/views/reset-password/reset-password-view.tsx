"use client";

import {
  Clock01Icon,
  SquareLock02Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState, useSyncExternalStore } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { Swap } from "~/components/swap";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { ApiError } from "~/lib/api-client";
import { maskEmail } from "~/modules/auth/mask-email";
import { useResetLink, useResetPassword } from "~/modules/auth/queries";
import { resetSchema, type ResetValues } from "~/modules/auth/schemas";
import { useErrorText } from "~/modules/auth/use-error-text";
import { Button, buttonVariants } from "~/ui/button";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import { AuthField } from "~/widgets/auth-shell/auth-field";
import { AuthNote } from "~/widgets/auth-shell/auth-note";
import { AuthNotice } from "~/widgets/auth-shell/auth-notice";
import { AuthScreen } from "~/widgets/auth-shell/auth-screen";
import { AuthLink } from "~/widgets/auth-shell/auth-switch";
import { NewPasswordField } from "~/widgets/auth-shell/new-password-field";

const isDeadLink = (error: unknown) =>
  error instanceof ApiError && error.code === "TOKEN_INVALID_OR_EXPIRED";

const subscribe = () => () => undefined;

/** The link's token, `null` without one and `undefined` until hydration, so
 * the page stays static. */
function useLinkToken(): string | null | undefined {
  return useSyncExternalStore(
    subscribe,
    () => new URLSearchParams(window.location.search).get("token"),
    () => undefined,
  );
}

function ResetStep({
  token,
  email,
  onDone,
  onExpired,
}: {
  token: string;
  email: string;
  onDone: () => void;
  onExpired: () => void;
}) {
  const t = useT("auth");
  const errorText = useErrorText();
  const reset = useResetPassword();
  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors },
  } = useForm<ResetValues>({
    resolver: zodResolver(resetSchema(email)),
    defaultValues: { password: "", confirm: "" },
  });
  const password = useWatch({ control, name: "password" });

  const onSubmit = handleSubmit((values) => {
    if (reset.isPending) return;
    reset.mutate(
      { token, password: values.password },
      {
        onSuccess: onDone,
        onError: (error) => {
          if (isDeadLink(error)) {
            onExpired();
          } else if (error instanceof ApiError && error.fieldErrors.password) {
            // The one rule only the server can check.
            setError(
              "password",
              { message: "passwordCommon" },
              { shouldFocus: true },
            );
          } else {
            toast.error(errorText(error));
          }
        },
      },
    );
  });

  const message = (field: keyof ResetValues) => {
    const key = errors[field]?.message;
    return key && t(`fields.${key}`);
  };

  return (
    <AuthScreen
      title={t("reset.title")}
      lead={t.rich("reset.lead", {
        email: () => (
          <bdi dir="ltr" className="text-foreground font-semibold">
            {maskEmail(email)}
          </bdi>
        ),
      })}
      onSubmit={onSubmit}
      actions={
        <Button
          type="submit"
          size="lg"
          loading={reset.isPending}
          className="w-full"
        >
          {t("reset.submit")}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        {/* Tells password managers whose password this is. */}
        <input
          type="hidden"
          name="username"
          autoComplete="username"
          value={email}
        />
        <NewPasswordField
          label={t("fields.newPassword")}
          value={password}
          error={message("password")}
          {...register("password")}
        />
        <AuthField
          label={t("fields.confirm")}
          icon={SquareLock02Icon}
          type="password"
          autoComplete="new-password"
          placeholder={t("fields.confirmHint")}
          error={message("confirm")}
          {...register("confirm")}
        />
      </div>
      <AuthNote>{t("reset.note")}</AuthNote>
    </AuthScreen>
  );
}

/** A used, replaced, mangled or older than 30 minutes link. */
function ExpiredStep() {
  const t = useT("auth");
  return (
    <AuthNotice
      icon={Clock01Icon}
      tone="mail"
      title={t("linkExpired.title")}
      lead={t("linkExpired.lead")}
      actions={
        <>
          <Link
            href="/forgot-password"
            className={buttonVariants({ size: "lg", className: "w-full" })}
          >
            <Ripple />
            {t("linkExpired.again")}
          </Link>
          <AuthLink href="/login" className="self-center text-sm">
            {t("forgot.back")}
          </AuthLink>
        </>
      }
    />
  );
}

function DoneStep() {
  const t = useT("auth");
  return (
    <AuthNotice
      icon={Tick02Icon}
      tone="done"
      title={t("resetDone.title")}
      lead={t("resetDone.lead")}
      actions={
        <Link
          href="/login"
          className={buttonVariants({ size: "lg", className: "w-full" })}
        >
          <Ripple />
          {t("signIn.title")}
        </Link>
      }
    />
  );
}

/** The form's shape while the link is checked. */
function ResetSkeleton() {
  return (
    <div className="flex flex-1 flex-col gap-6 max-lg:mx-auto max-lg:w-full max-lg:max-w-[480px] max-lg:px-4 max-lg:pt-2">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-4 w-full" />
      </div>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-12 w-full rounded-lg" />
          <Skeleton className="h-1 w-full" />
          <Skeleton className="h-4 w-full" />
        </div>
        <div className="flex flex-col gap-2">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-12 w-full rounded-lg" />
        </div>
      </div>
      <Skeleton className="h-[43px] w-full rounded-xl" />
      <Skeleton className="h-12 w-full rounded-lg max-lg:mt-auto max-lg:mb-4" />
    </div>
  );
}

/**
 * `/reset-password?token=` (boards `AuthReset`, `AuthResetDone`,
 * `AuthLinkExpired` and their phone versions): where the emailed link lands.
 * The link is checked on arrival, so a dead one says so before anyone types.
 */
export function ResetPasswordView() {
  const t = useT("auth");
  const errorText = useErrorText();
  const token = useLinkToken();
  const link = useResetLink(token);
  const [outcome, setOutcome] = useState<"done" | "expired">();

  const content = () => {
    if (outcome === "done") return <DoneStep />;
    if (outcome === "expired" || token === null || isDeadLink(link.error)) {
      return <ExpiredStep />;
    }
    if (token && link.data) {
      return (
        <ResetStep
          token={token}
          email={link.data}
          onDone={() => setOutcome("done")}
          onExpired={() => setOutcome("expired")}
        />
      );
    }
    if (link.error) {
      return (
        <AuthScreen
          title={t("reset.loadFailed")}
          lead={errorText(link.error)}
          onSubmit={(event) => {
            event.preventDefault();
            void link.refetch();
          }}
          actions={
            <Button
              type="submit"
              size="lg"
              loading={link.isFetching}
              className="w-full"
            >
              {t("code.retry")}
            </Button>
          }
        />
      );
    }
    return <ResetSkeleton />;
  };
  const loading = !outcome && token !== null && link.isPending;
  return (
    <Swap
      id={loading ? "loading" : "ready"}
      className="flex min-h-0 flex-1 flex-col"
    >
      {content()}
    </Swap>
  );
}
