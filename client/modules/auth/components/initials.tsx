import { UserIcon } from "@hugeicons/core-free-icons";

import { cn } from "~/lib/utils";
import { Icon } from "~/ui/icon";

/** The black circle with a person's initials. Decorative: the name is always
 * next to it. Until the name is known, a person icon that fades into them. */
export function Initials({
  name,
  className,
}: {
  name: string | undefined;
  className?: string;
}) {
  const words = (name ?? "").trim().split(/\s+/);
  const letters = [words[0], words.length > 1 ? words.at(-1) : undefined]
    // By code point, so an emoji or a rare letter isn't cut in half.
    .map((word) => Array.from(word ?? "")[0] ?? "")
    .join("\u200c");
  return (
    <span
      aria-hidden
      className={cn(
        "bg-foreground text-background grid shrink-0 place-items-center rounded-full font-bold uppercase",
        className,
      )}
    >
      <Icon
        icon={UserIcon}
        size={18}
        className={cn(
          "col-start-1 row-start-1 transition-opacity duration-300",
          name && "opacity-0",
        )}
      />
      <span
        className={cn(
          "col-start-1 row-start-1 transition-opacity duration-300",
          !name && "opacity-0",
        )}
      >
        {letters}
      </span>
    </span>
  );
}
