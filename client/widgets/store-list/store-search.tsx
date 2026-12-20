"use client";

import { Search01Icon } from "@hugeicons/core-free-icons";
import { useEffect, useRef, useState } from "react";

import { useHydrated } from "~/hooks/use-hydrated";
import { Icon } from "~/ui/icon";
import {
  useVoiceField,
  VoiceButton,
  VoiceStatus,
} from "~/widgets/search/voice";

/** How long after the last letter it searches. */
const PAUSE_MS = 250;

/** A list's own search field: filters it while typing. "Search stores by name",
 * or "Search in TechHub". */
export function StoreSearch({
  label,
  meaning,
  value,
  onSearch,
}: {
  label: string;
  /** What the voice search listens for. */
  meaning: "stores" | "products";
  value: string;
  onSearch: (text: string) => void;
}) {
  const hydrated = useHydrated();
  /** Typed or heard, but not searched for yet. */
  const [draft, setDraft] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const search = (text: string) => {
    clearTimeout(timer.current);
    setDraft(null);
    onSearch(text);
  };
  const [scope, voice] = useVoiceField({
    meaning,
    onText: setDraft,
    onDone: search,
  });
  return (
    <div ref={scope}>
      <label className="bg-muted text-faint focus-within:border-foreground focus-within:bg-background flex h-11 items-center gap-2 rounded-lg border border-transparent px-3 transition-colors duration-200 md:h-[38px]">
        <Icon icon={Search01Icon} size={16} />
        <input
          type="search"
          value={draft ?? value}
          disabled={!hydrated}
          maxLength={100}
          onChange={(event) => {
            const text = event.target.value;
            voice.stop();
            setDraft(text);
            clearTimeout(timer.current);
            timer.current = setTimeout(() => search(text), PAUSE_MS);
          }}
          placeholder={label}
          aria-label={label}
          className="text-foreground placeholder:text-faint min-w-0 flex-1 bg-transparent text-base outline-none md:text-[13px] [&::-webkit-search-cancel-button]:hidden"
        />
        <VoiceButton voice={voice} className="-me-2" />
      </label>
      <VoiceStatus state={voice.state} />
    </div>
  );
}
