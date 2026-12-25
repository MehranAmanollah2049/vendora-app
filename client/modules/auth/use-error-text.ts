import { useT } from "~/i18n/use-t";
import { ApiError } from "~/lib/api-client";

/** What to tell the person when an auth call fails for a reason that isn't
 * one field's. The server's messages are English, so the code decides. */
export function useErrorText() {
  const t = useT("auth.errors");
  return (error: unknown): string => {
    if (error instanceof ApiError) {
      if (error.code === "RATE_LIMITED") {
        const minutes = Math.ceil((error.retryAfterSeconds ?? 60) / 60);
        return t("rateLimited", { minutes });
      }
      if (error.code === "EMAIL_FAILED") return t("emailFailed");
      if (error.code === "TELEGRAM_NOT_LINKED") return t("telegramNotLinked");
      if (error.code === "STORE_BUSY") return t("storeBusy");
      if (error.code === "FEATURED_FULL") return t("featuredFull");
      if (error.code === "OWN_ACCOUNT") return t("ownAccount");
      if (error.code === "LAST_ADMIN") return t("lastAdmin");
      if (error.code === "STORE_SUSPENDED") return t("storeSuspended");
      // The check was cancelled (PRD §5).
      if (error.code === "VERIFICATION_REQUIRED")
        return t("verificationRequired");
      if (error.status === 0) return t("network");
    }
    return t("generic");
  };
}
