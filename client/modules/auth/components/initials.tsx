import { cn } from "~/lib/utils";

/** The black circle with a person's initials. Decorative: the name is always
 * next to it. */
export function Initials({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  const words = name.trim().split(/\s+/);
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
      {letters}
    </span>
  );
}
