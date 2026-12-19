"use client";

import { ArrowDown01Icon, ArrowUp01Icon } from "@hugeicons/core-free-icons";
import { useId, useState, type ReactNode } from "react";

import { Collapse } from "~/components/collapse";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";

export function BackToTop() {
  const t = useT("shell");
  return (
    <button
      type="button"
      onClick={() => {
        const reduce = window.matchMedia(
          "(prefers-reduced-motion: reduce)",
        ).matches;
        window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
      }}
      className="border-border text-foreground hover:border-foreground focus-visible:ring-ring relative ms-auto inline-flex h-[34px] shrink-0 items-center gap-1.5 rounded-full border px-3 font-medium transition-colors duration-200 outline-none focus-visible:ring-2"
    >
      <Ripple />
      <Icon icon={ArrowUp01Icon} size={16} />
      {t("backToTop")}
    </button>
  );
}

/** One link column of the phone footer. */
export function FooterAccordion({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="border-border border-b">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className="focus-visible:ring-ring relative flex h-[52px] w-full items-center justify-between rounded-lg text-[15px] font-semibold outline-none focus-visible:ring-2"
      >
        <Ripple className="-inset-x-2" />
        {title}
        <Icon
          icon={ArrowDown01Icon}
          size={18}
          className={cn(
            "text-muted-foreground transition-transform duration-300 motion-reduce:transition-none",
            open && "rotate-180",
          )}
        />
      </button>
      <div id={id}>
        <Collapse show={open}>
          <div className="flex flex-col pb-2">{children}</div>
        </Collapse>
      </div>
    </div>
  );
}
