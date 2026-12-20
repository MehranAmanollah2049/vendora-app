import { StarIcon } from "@hugeicons/core-free-icons";

import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { Icon } from "~/ui/icon";

/** Five stars, the first `rating` (rounded) of them yellow. */
export function Stars({
  rating,
  size = 15,
}: {
  rating: number;
  size?: number;
}) {
  const t = useT("reviews");
  return (
    <span
      role="img"
      aria-label={t("stars", { rating })}
      className="flex shrink-0 gap-0.5"
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <Icon
          key={n}
          icon={StarIcon}
          size={size}
          className={cn(
            "[&_path]:fill-current",
            n <= Math.round(rating) ? "text-star" : "text-badge-border",
          )}
        />
      ))}
    </span>
  );
}
