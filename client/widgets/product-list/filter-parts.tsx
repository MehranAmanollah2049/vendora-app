"use client";

import { RadioGroup } from "@base-ui/react/radio-group";
import { ArrowDown01Icon, Search01Icon } from "@hugeicons/core-free-icons";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState, type ReactNode } from "react";

import { Collapse } from "~/components/collapse";
import {
  CheckRow,
  FilterSection,
  RadioRow,
  Unavailable,
} from "~/components/filter-controls";
import { Glide } from "~/components/glide";
import { useHydrated } from "~/hooks/use-hydrated";
import { useT } from "~/i18n/use-t";
import { normalizeSearch } from "~/lib/normalize-search";
import { cn } from "~/lib/utils";
import type { Meaning } from "~/modules/search/use-voice";
import { Icon, type IconSvgElement } from "~/ui/icon";
import {
  useVoiceField,
  VoiceButton,
  VoiceStatus,
} from "~/widgets/search/voice";

// What the filter panels are made of: of the product lists and the stores.

export const toggled = <T,>(list: T[], value: T, on: boolean) =>
  on ? [...list, value] : list.filter((v) => v !== value);

export type Section = {
  key: string;
  title: string;
  icon: IconSvgElement;
  /** Active values. */
  count: number;
  /** Whether it starts open. */
  open: boolean;
  children: ReactNode;
};

/** The sections under each other: the same in the desktop sidebar and the
 * phone sheet. */
export function FilterSections({
  sections,
  unavailable,
}: {
  sections: Section[];
  /** Why a choice is off. */
  unavailable: string;
}) {
  const t = useT("filters");
  const hydrated = useHydrated();
  const reduce = useReducedMotion();
  const [flipped, setFlipped] = useState<Record<string, boolean>>({});
  return (
    // Until React runs, nothing in it can react.
    <fieldset disabled={!hydrated} className="min-w-0 disabled:opacity-60">
      <legend className="sr-only">{t("title")}</legend>
      <Unavailable value={unavailable}>
        <AnimatePresence initial={false}>
          {sections.map(({ key, open: opens, children, ...head }) => {
            const open = flipped[key] ?? opens;
            return (
              // Another category brings other sections: they open and close in
              // place.
              <motion.div
                key={key}
                initial={{ height: 0 }}
                animate={{
                  height: "auto",
                  transitionEnd: { overflow: "visible" },
                }}
                exit={{ height: 0, overflow: "hidden" }}
                transition={{
                  duration: reduce ? 0 : 0.2,
                  ease: [0.2, 0.8, 0.2, 1],
                }}
                style={{ overflow: "hidden" }}
                // Room for the rows' hover, as inside a section.
                className="-mx-2 px-2"
              >
                <FilterSection
                  {...head}
                  open={open}
                  onToggle={() => setFlipped({ ...flipped, [key]: !open })}
                >
                  {children}
                </FilterSection>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </Unavailable>
    </fieldset>
  );
}

export const Rows = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-col gap-0.5">{children}</div>
);

/** Checkboxes with a search field and "Show all" once there are more than
 * `few`. */
export function SearchList({
  items,
  few,
  chosen,
  onChange,
  meaning,
  text,
}: {
  items: { slug: string; name: string; count: number }[];
  few: number;
  chosen: string[];
  onChange: (chosen: string[]) => void;
  /** What a spoken search can mean. */
  meaning: Meaning;
  text: { search: string; showAll: string; none: string };
}) {
  const t = useT("filters");
  const [search, setSearch] = useState("");
  const [all, setAll] = useState(false);
  const [scope, voice] = useVoiceField({
    meaning,
    onText: setSearch,
    onDone: setSearch,
  });
  // Half a sentence finds nothing.
  const words = voice.busy ? "" : normalizeSearch(search);
  // The slug is the English name, so "apple" finds اپل too.
  const matches = (item: { slug: string; name: string }) =>
    normalizeSearch(`${item.name} ${item.slug}`).includes(words);
  const many = items.length > few;
  // The hidden ones aren't drawn at all: there can be dozens.
  const shown = items.filter((item, i) =>
    words ? matches(item) : all || i < few || chosen.includes(item.slug),
  );
  return (
    <div className="flex flex-col">
      {many && (
        <div ref={scope} className="mb-2">
          <label className="bg-muted text-faint focus-within:border-foreground focus-within:bg-background flex h-10 items-center gap-2 rounded-lg border border-transparent px-3 transition-colors duration-200 md:h-[38px]">
            <Icon icon={Search01Icon} size={16} />
            <input
              type="search"
              value={search}
              onChange={(event) => {
                voice.stop();
                setSearch(event.target.value);
              }}
              placeholder={text.search}
              aria-label={text.search}
              className="text-foreground placeholder:text-faint min-w-0 flex-1 bg-transparent text-base outline-none md:text-[13px] [&::-webkit-search-cancel-button]:hidden"
            />
            <VoiceButton voice={voice} className="-me-2" />
          </label>
          <VoiceStatus state={voice.state} />
        </div>
      )}
      {/* Wider than the column, so a row's hover and focus aren't clipped. */}
      <div className="-mx-2">
        <Glide on={shown.map((item) => item.slug).join()}>
          <div className="flex flex-col gap-0.5 px-2">
            {shown.map(({ slug, name, count }) => (
              <CheckRow
                key={slug}
                label={name}
                count={count}
                checked={chosen.includes(slug)}
                onChange={(next) => onChange(toggled(chosen, slug, next))}
              />
            ))}
          </div>
        </Glide>
      </div>
      <Collapse show={!!words && shown.length === 0}>
        <p role="status" className="text-faint py-2 text-[13px]">
          {text.none}
        </p>
      </Collapse>
      <Collapse show={many && !words}>
        <button
          type="button"
          aria-expanded={all}
          onClick={() => setAll(!all)}
          className="text-link hover:text-link-hover focus-visible:ring-ring inline-flex h-11 items-center gap-1 rounded-md text-[13px] font-semibold transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset md:h-8"
        >
          {all ? t("showLess") : text.showAll}
          <Icon
            icon={ArrowDown01Icon}
            size={14}
            className={cn(
              "transition-transform duration-300 motion-reduce:transition-none",
              all && "rotate-180",
            )}
          />
        </button>
      </Collapse>
    </div>
  );
}

/** "Any", then each step up. */
export function Steps<N extends number>({
  label,
  steps,
  counts,
  value,
  nameOf,
  onChange,
  children,
}: {
  label: string;
  steps: readonly N[];
  counts: Record<string, number>;
  value: N | null;
  nameOf: (step: N) => string;
  onChange: (step: N | null) => void;
  children: (step: N) => ReactNode;
}) {
  const t = useT("filters");
  const off = (step: N) => !counts[step] && step !== value;
  return (
    <RadioGroup
      aria-label={label}
      value={String(value ?? 0)}
      onValueChange={(next) => {
        const step = steps.find((n) => String(n) === next) ?? null;
        if (step === null || !off(step)) onChange(step);
      }}
      className="flex flex-col gap-0.5"
    >
      <RadioRow value="0" checked={value === null} count={1} label={t("any")}>
        {t("any")}
      </RadioRow>
      {steps.map((step) => (
        <RadioRow
          key={step}
          value={String(step)}
          checked={step === value}
          count={counts[step] ?? 0}
          label={nameOf(step)}
        >
          {children(step)}
        </RadioRow>
      ))}
    </RadioGroup>
  );
}
