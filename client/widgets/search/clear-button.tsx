import { Cancel01Icon } from "@hugeicons/core-free-icons";

import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";

/** The buttons in the field are round and sit close (owner, 2026-12-19). */
export const ROUND =
  "w-9 before:inset-x-0 before:rounded-full [&>[data-ripple]]:inset-x-0 [&>[data-ripple]]:rounded-full";

/** The × of a phone's search field, the same one open and closed; it grows in
 * with the first letter and shrinks away with the last. */
export function ClearButton({
  shown,
  onClick,
  className,
}: {
  shown: boolean;
  onClick: () => void;
  className?: string;
}) {
  const t = useT("search");
  return (
    <Button
      variant="icon"
      aria-label={t("clear")}
      inert={!shown}
      onClick={onClick}
      className={cn(
        "text-muted-foreground transition-[scale,translate] duration-200 motion-reduce:transition-none",
        !shown && "scale-0",
        ROUND,
        className,
      )}
    >
      <Icon icon={Cancel01Icon} size={16} />
    </Button>
  );
}
