"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";

import { TelegramIcon } from "~/components/brand-icons";
import { useRouter } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import {
  loadTelegramLogin,
  requestTelegramToken,
  TelegramPopupBlockedError,
} from "~/lib/telegram";
import { Button } from "~/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "~/ui/tooltip";

import { useTelegramSignIn } from "../queries";
import { withReturnTo } from "../return-to";
import { useErrorText } from "../use-error-text";
import { useReturnTo } from "../use-return-to";

/** Signs in an account that connected Telegram in its profile; it never
 * creates one (PRD §5), so `/signup` doesn't show it. */
export function TelegramButton() {
  const t = useT("auth");
  const errorText = useErrorText();
  const router = useRouter();
  const returnTo = useReturnTo();
  const signIn = useTelegramSignIn();
  const [asking, setAsking] = useState(false);
  // Stays busy after a success, until the next page replaces this one.
  const busy = asking || signIn.isSuccess;

  // Loaded ahead, so the click can open the popup at once. A failed load is
  // tried again, and reported, on the click.
  useEffect(() => {
    loadTelegramLogin().catch(() => undefined);
  }, []);

  const onClick = async () => {
    if (busy) return;
    setAsking(true);
    try {
      const idToken = await requestTelegramToken(await loadTelegramLogin());
      // Closed without confirming: nothing to say.
      if (!idToken) return;
      const result = await signIn.mutateAsync(idToken);
      // Two-factor sign-in on: the app's code first.
      if ("challenge" in result) {
        router.push(withReturnTo("/sign-in-code", returnTo));
      } else router.replace(returnTo);
    } catch (error) {
      toast.error(
        error instanceof TelegramPopupBlockedError
          ? t("errors.popupBlocked")
          : errorText(error),
      );
    } finally {
      setAsking(false);
    }
  };

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            type="button"
            variant="secondary"
            loading={busy}
            icon={<TelegramIcon />}
            onClick={() => void onClick()}
          />
        }
      >
        {t("social.telegram")}
      </TooltipTrigger>
      <TooltipContent align="end">{t("social.telegramHint")}</TooltipContent>
    </Tooltip>
  );
}
