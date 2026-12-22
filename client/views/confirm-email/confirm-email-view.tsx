"use client";

import {
  Clock01Icon,
  MailValidation01Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";

import { Swap } from "~/components/swap";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { ApiError } from "~/lib/api-client";
import { verifyEmail } from "~/modules/auth/api";
import { authKeys } from "~/modules/auth/queries";
import { useErrorText } from "~/modules/auth/use-error-text";
import { Button, buttonVariants } from "~/ui/button";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import { AuthNotice } from "~/widgets/auth-shell/auth-notice";

const subscribe = () => () => undefined;

/** The link's token, `null` without one and `undefined` until hydration. */
function useLinkToken(): string | null | undefined {
  return useSyncExternalStore(
    subscribe,
    () => new URLSearchParams(window.location.search).get("token"),
    () => undefined,
  );
}

/**
 * `/confirm-email?token=` (boards `AuthEmailChanged`,
 * `MobileAuthEmailChanged`, `AuthLinkExpired`): where the confirm link of an
 * email change lands. Opening it is the confirmation, signed in or not.
 */
export function ConfirmEmailView() {
  const t = useT("auth");
  const errorText = useErrorText();
  const queryClient = useQueryClient();
  const token = useLinkToken();
  // A query, not a mutation, so a second render (Strict Mode, a refocus)
  // never spends the link twice.
  const confirm = useQuery({
    queryKey: [...authKeys.all, "confirm-email", token],
    queryFn: async () => {
      const result = await verifyEmail(token!);
      void queryClient.invalidateQueries({ queryKey: authKeys.me() });
      void queryClient.invalidateQueries({ queryKey: authKeys.security() });
      return result.email;
    },
    enabled: !!token,
    retry: false,
    staleTime: Infinity,
    gcTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const code = confirm.error instanceof ApiError && confirm.error.code;
  const toAccount = (
    <Link
      href="/account/profile"
      className={buttonVariants({ size: "lg", className: "w-full" })}
    >
      <Ripple />
      {t("emailChanged.toAccount")}
    </Link>
  );

  const content = () => {
    if (confirm.data) {
      return (
        <AuthNotice
          icon={Tick02Icon}
          tone="done"
          title={t("emailChanged.title")}
          lead={t.rich("emailChanged.lead", {
            email: () => (
              <bdi dir="ltr" className="text-foreground font-semibold">
                {confirm.data}
              </bdi>
            ),
          })}
          actions={toAccount}
        />
      );
    }
    if (token === null || code === "TOKEN_INVALID_OR_EXPIRED") {
      return (
        <AuthNotice
          icon={Clock01Icon}
          tone="mail"
          title={t("linkExpired.title")}
          lead={t("emailChanged.expiredLead")}
          actions={toAccount}
        />
      );
    }
    if (code === "EMAIL_TAKEN") {
      return (
        <AuthNotice
          icon={MailValidation01Icon}
          tone="mail"
          title={t("emailChanged.taken")}
          lead={t("emailChanged.takenLead")}
          actions={toAccount}
        />
      );
    }
    if (confirm.error) {
      return (
        <AuthNotice
          icon={MailValidation01Icon}
          tone="mail"
          title={t("emailChanged.loadFailed")}
          lead={errorText(confirm.error)}
          actions={
            <Button
              size="lg"
              className="w-full"
              loading={confirm.isFetching}
              onClick={() => void confirm.refetch()}
            >
              {t("code.retry")}
            </Button>
          }
        />
      );
    }
    return (
      <div className="flex flex-1 flex-col items-center gap-4 max-lg:px-4 max-lg:pt-10 lg:justify-center">
        <Skeleton className="size-14 rounded-2xl" />
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-4 w-full max-w-sm" />
        <Skeleton className="h-12 w-full max-w-sm rounded-lg" />
      </div>
    );
  };
  return (
    <Swap
      id={confirm.isPending && token !== null ? "loading" : "ready"}
      className="flex min-h-0 flex-1 flex-col"
    >
      {content()}
    </Swap>
  );
}
