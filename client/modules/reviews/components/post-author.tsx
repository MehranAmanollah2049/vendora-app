import type { ReactNode } from "react";

import { cn } from "~/lib/utils";
import { Initials } from "~/modules/auth/components/initials";

/** Who wrote a review, question or answer: their photo (initials without
 * one), the name with its `badges` ("Buyer"), and under them `about` (the
 * date, and for a review its variant and store). */
export function PostAuthor({
  name,
  photo,
  badges,
  about,
  className,
}: {
  name: string;
  photo: string | null;
  badges?: ReactNode;
  about?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 items-center gap-2.5", className)}>
      <Initials name={name} src={photo} className="size-9 text-xs" />
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="flex min-w-0 items-center gap-2">
          <bdi dir="auto" className="truncate text-[13px] font-semibold">
            {name}
          </bdi>
          {badges}
        </span>
        {about && (
          <span className="text-muted-foreground text-xs md:text-[13px]">
            {about}
          </span>
        )}
      </span>
    </div>
  );
}
