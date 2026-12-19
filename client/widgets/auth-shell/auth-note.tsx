import { InformationCircleIcon } from "@hugeicons/core-free-icons";
import type { ReactNode } from "react";

import { Icon } from "~/ui/icon";

/** The grey note under an auth form. */
export function AuthNote({ children }: { children: ReactNode }) {
  return (
    <p className="bg-muted text-muted-foreground flex items-start gap-2 rounded-xl px-3.5 py-3 text-[13px] leading-[1.45]">
      <Icon
        icon={InformationCircleIcon}
        size={15}
        className="text-faint mt-px"
      />
      {children}
    </p>
  );
}
