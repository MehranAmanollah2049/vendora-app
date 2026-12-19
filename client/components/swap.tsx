import type { ReactNode } from "react";

import { Glide } from "./glide";

/**
 * Puts new content in place of the old whenever `id` changes: a skeleton's
 * data, another tab. At once, with no fade: two copies on screen look slow and
 * are (owner, 2026-12-19). Only the box glides to its new size. `className`
 * lays out the content.
 */
export function Swap({
  id,
  className,
  children,
}: {
  id: string | number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Glide on={id} className={className}>
      <div key={id} className={className}>
        {children}
      </div>
    </Glide>
  );
}
