"use client";

import { Share08Icon } from "@hugeicons/core-free-icons";
import { toast } from "sonner";

import { useHydrated } from "~/hooks/use-hydrated";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";

/** Shares the page itself, without what its URL filters: the phone's own share
 * sheet, or the link copied. */
export function ShareButton({
  name,
  label,
  variant = "secondary",
  className,
}: {
  name: string;
  /** "Share brand". */
  label: string;
  variant?: "secondary" | "icon";
  className?: string;
}) {
  const t = useT("common");
  const hydrated = useHydrated();
  const share = async () => {
    const url = window.location.origin + window.location.pathname;
    if ("share" in navigator) {
      // It also fails when the visitor closes it.
      await navigator.share({ title: name, url }).catch(() => undefined);
      return;
    }
    try {
      await (navigator as Navigator).clipboard.writeText(url);
      toast.success(t("copied"));
    } catch {
      toast.error(t("copyFailed"));
    }
  };
  return (
    <Button
      variant={variant}
      disabled={!hydrated}
      aria-label={label}
      onClick={() => void share()}
      className={cn(
        variant === "secondary" &&
          "size-10 px-0 before:absolute before:-inset-0.5",
        className,
      )}
    >
      <Icon icon={Share08Icon} size={variant === "icon" ? 20 : 18} />
    </Button>
  );
}
