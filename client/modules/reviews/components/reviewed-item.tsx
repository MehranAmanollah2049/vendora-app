import Image from "next/image";

import { cn } from "~/lib/utils";

import type { Reviewable } from "../types";

/** The product a review is about: photo, title and variant. */
export const ReviewedItem = ({
  item,
  off = false,
}: {
  item: Pick<Reviewable, "title" | "image" | "variantLabel">;
  off?: boolean;
}) => (
  <>
    <span
      className={cn(
        "bg-muted grid size-11 shrink-0 place-items-center rounded-lg",
        off && "opacity-50",
      )}
    >
      <Image
        src={item.image}
        alt=""
        width={44}
        height={44}
        className="size-11 object-contain p-1"
      />
    </span>
    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span
        className={cn("truncate text-sm font-semibold", off && "text-faint")}
      >
        {item.title}
      </span>
      {item.variantLabel && (
        <span
          className={cn(
            "truncate text-xs",
            off ? "text-faint" : "text-muted-foreground",
          )}
        >
          <bdi>{item.variantLabel}</bdi>
        </span>
      )}
    </span>
  </>
);
