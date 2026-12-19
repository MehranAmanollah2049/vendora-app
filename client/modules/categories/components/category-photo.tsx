import Image from "next/image";

import { cn } from "~/lib/utils";

import type { Category } from "../types";
import { CategoryIcon } from "./category-icon";

/** A tile's photo, or the category's icon while it has none. */
export function CategoryPhoto({
  category: { image, icon },
  className,
}: {
  category: Category;
  className?: string;
}) {
  return image ? (
    <Image
      src={image}
      alt=""
      width={124}
      height={124}
      className={cn("object-contain", className)}
    />
  ) : (
    <CategoryIcon name={icon} size={32} className="text-faint" />
  );
}
