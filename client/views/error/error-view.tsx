"use client";

import { RefreshIcon } from "@hugeicons/core-free-icons";
import { useEffect, useState, useTransition } from "react";

import { Swap } from "~/components/swap";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { ApiError } from "~/lib/api-client";
import { cn } from "~/lib/utils";
import { Button, buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import {
  ACTION,
  RED_ACTION,
  StatusPage,
} from "~/widgets/status-page/status-page";

/** What finds this error in a server log: Next's digest or the API's request
 * id. An error born in the browser has neither. */
function referenceOf(error: unknown): string | undefined {
  const id =
    error instanceof ApiError
      ? error.requestId
      : error instanceof Error && "digest" in error
        ? error.digest
        : undefined;
  return id ? `ERR-${String(id)}` : undefined;
}

/** The error page (PRD §12.15, boards `ServerError` and `MobileServerError`). */
export function ErrorView({
  error,
  retry,
}: {
  error: unknown;
  /** Next's: fetches the page again too, which `reset()` does not. */
  retry: () => void;
}) {
  const t = useT();
  const [retrying, startRetry] = useTransition();
  const reference = referenceOf(error);

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <StatusPage
      code={500}
      eyebrow={t("pageError.eyebrow")}
      title={t("pageError.title")}
      text={[t("pageError.text"), reference && t("pageError.support")]
        .filter(Boolean)
        .join(" ")}
    >
      <div className="mt-5 flex gap-2.5 max-md:w-full">
        <Button
          loading={retrying}
          icon={<Icon icon={RefreshIcon} size={18} />}
          onClick={() => startRetry(() => retry())}
          className={RED_ACTION}
        >
          {t("auth.code.retry")}
        </Button>
        <Link
          href="/"
          className={cn(buttonVariants({ variant: "secondary" }), ACTION)}
        >
          <Ripple />
          {t("notFound.home")}
        </Link>
      </div>
      {reference && <Reference code={reference} />}
    </StatusPage>
  );
}

function Reference({ code }: { code: string }) {
  const t = useT("pageError");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      // Not allowed or not https: the code can still be selected by hand.
    }
  };

  return (
    <div className="text-muted-foreground mt-7 flex items-center justify-center gap-3 rounded-xl border border-dashed py-2.5 ps-3.5 pe-2.5 text-[13px] font-medium max-md:w-full">
      <span>{t("reference")}</span>
      <code
        dir="ltr"
        className="text-foreground min-w-0 truncate font-mono font-semibold tracking-[.02em] select-all"
      >
        {code}
      </code>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => void copy()}
        className="h-8 font-semibold before:absolute before:inset-x-0 before:-inset-y-1.5"
      >
        <span aria-live="polite">
          <Swap id={copied ? "copied" : "copy"}>
            {t(copied ? "copied" : "copy")}
          </Swap>
        </span>
      </Button>
    </div>
  );
}
