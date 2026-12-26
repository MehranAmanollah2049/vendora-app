"use client";

import {
  BubbleChatQuestionIcon,
  ChartLineData02Icon,
  File02Icon,
  LeftToRightListBulletIcon,
  StarIcon,
} from "@hugeicons/core-free-icons";
import { useEffect, useState } from "react";

import { useT } from "~/i18n/use-t";
import { Icon } from "~/ui/icon";

import {
  ABOUT_ID,
  HISTORY_ID,
  QUESTIONS_ID,
  REVIEWS_ID,
  SPECS_ID,
  ToPart,
} from "./parts";

const TABS = [
  { id: ABOUT_ID, icon: File02Icon, label: "description" },
  { id: HISTORY_ID, icon: ChartLineData02Icon, label: "priceHistory" },
  { id: SPECS_ID, icon: LeftToRightListBulletIcon, label: "specs" },
  { id: REVIEWS_ID, icon: StarIcon, label: "reviews" },
  { id: QUESTIONS_ID, icon: BubbleChatQuestionIcon, label: "questions" },
] as const;

/** Desktop: links to the parts of the lower page that stay on top of it; the
 * part being read is marked (PRD §12.4). */
export function SectionTabs() {
  const t = useT("product");
  const [current, setCurrent] = useState<string>(ABOUT_ID);

  useEffect(() => {
    const seen = new Map<Element, boolean>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) seen.set(e.target, e.isIntersecting);
        const first = [...seen]
          .filter(([, inView]) => inView)
          .map(([part]) => part)
          .sort(
            (a, b) =>
              a.getBoundingClientRect().top - b.getBoundingClientRect().top,
          )[0];
        if (first) setCurrent(first.id);
      },
      // From under the tabs to the middle of the screen.
      { rootMargin: "-60px 0px -50% 0px" },
    );
    for (const { id } of TABS) {
      const part = document.getElementById(id);
      if (part) observer.observe(part);
    }
    return () => observer.disconnect();
  }, []);

  return (
    <nav
      aria-label={t("sections")}
      className="border-border bg-background below-header-0 sticky z-20 mt-6 flex gap-6 border-b max-md:hidden"
    >
      {TABS.map(({ id, icon, label }) => (
        <ToPart
          key={id}
          part={id}
          aria-current={id === current || undefined}
          className="group text-muted-foreground hover:text-foreground aria-[current=true]:text-foreground after:bg-brand focus-visible:ring-ring relative flex h-12 items-center gap-[7px] rounded-sm text-sm transition-colors duration-200 outline-none after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:scale-x-0 after:rounded-full after:transition-transform after:duration-300 focus-visible:ring-2 aria-[current=true]:font-semibold aria-[current=true]:after:scale-x-100 motion-reduce:after:transition-none"
        >
          <Icon
            icon={icon}
            size={17}
            className="text-faint group-hover:text-brand group-aria-[current=true]:text-brand transition-colors duration-200"
          />
          {/* Bold takes more room: it is kept from the start. */}
          <span className="grid *:col-start-1 *:row-start-1">
            <span>{t(label)}</span>
            <span aria-hidden className="invisible font-semibold">
              {t(label)}
            </span>
          </span>
        </ToPart>
      ))}
    </nav>
  );
}
