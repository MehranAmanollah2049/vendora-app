"use client";

import {
  AlertCircleIcon,
  ArrowLeft02Icon,
  Cancel01Icon,
  Mic01Icon,
  Search01Icon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import {
  useEffect,
  useState,
  type KeyboardEvent,
  type RefObject,
  type SubmitEvent,
} from "react";

import { Collapse } from "~/components/collapse";
import { useRouter } from "~/i18n/navigation";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { startProgress } from "~/lib/progress";
import { cn } from "~/lib/utils";
import { MAX_QUERY, MIN_QUERY, useSuggestions } from "~/modules/search/queries";
import { addRecentSearch } from "~/modules/search/recent-searches";
import { stripFillers } from "~/modules/search/strip-fillers";
import { hasVoice, useVoice } from "~/modules/search/use-voice";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";

import { resultsPath, SearchStart } from "./search-start";
import { SearchSuggestions } from "./search-suggestions";

const DEBOUNCE_MS = 250;
/** The buttons in the field are round and sit close (owner, 2026-12-19);
 * they pop in as it opens. */
const ROUND =
  "w-9 before:inset-x-0 before:rounded-full [&>[data-ripple]]:inset-x-0 [&>[data-ripple]]:rounded-full";
const POP =
  "animate-in zoom-in-0 duration-400 delay-150 fill-mode-backwards motion-reduce:animate-none";

/** The last `value` that stood still for a moment. */
function useSettled(value: string): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [value]);
  return settled;
}

/** Up and down move through the links under the field; typing goes on in the
 * field wherever the focus is. */
function onKeyDown(
  event: KeyboardEvent<HTMLElement>,
  input: HTMLInputElement | null,
) {
  const { key } = event;
  if (key === "ArrowDown" || key === "ArrowUp") {
    const stops = [
      input,
      ...event.currentTarget.querySelectorAll<HTMLElement>("a[href]"),
    ];
    const at = stops.indexOf(document.activeElement as HTMLElement);
    if (at < 0) return;
    event.preventDefault();
    const next = at + (key === "ArrowDown" ? 1 : -1);
    stops[(next + stops.length) % stops.length]?.focus();
  } else if (
    event.target instanceof HTMLAnchorElement &&
    (key === "Backspace" || (key.length === 1 && key !== " ")) &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey
  ) {
    input?.focus();
  }
}

/** What the open search shows: the field, then recent and trending searches,
 * or suggestions while typing. */
export function SearchPanel({
  full,
  input,
  onClose,
}: {
  full: boolean;
  input: RefObject<HTMLInputElement | null>;
  onClose: () => void;
}) {
  const t = useT();
  const locale = useLocale() as Locale;
  const router = useRouter();
  const [text, setText] = useState("");
  const q = text.trim();
  const settled = useSettled(q);
  const found = useSuggestions(settled);
  const typing = q.length >= MIN_QUERY && (found.data || found.isError);
  const { isFetching } = found;
  useEffect(() => (isFetching ? startProgress() : undefined), [isFetching]);

  /** Every way to the results ends here: remembered, then closed. */
  const leave = (term?: string) => {
    if (term) addRecentSearch(term);
    onClose();
  };
  const search = (term: string) => {
    const asked = term.trim().slice(0, MAX_QUERY).trim();
    if (!asked) return;
    leave(asked);
    router.push(resultsPath(asked));
  };

  const voice = useVoice(locale, setText, (heard) => {
    const asked = stripFillers(heard, locale);
    setText(asked);
    search(asked);
  });
  const listening = voice.state === "listening";

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    voice.stop();
    search(text);
  };
  const close = (
    <Button
      variant="icon"
      aria-label={t(full ? "common.back" : "search.close")}
      onClick={onClose}
      className={cn(!full && ["text-muted-foreground", ROUND, POP])}
    >
      <Icon
        icon={full ? ArrowLeft02Icon : Cancel01Icon}
        size={full ? 20 : 16}
        flip={full}
      />
    </Button>
  );

  return (
    <div
      onKeyDown={(event) => onKeyDown(event, input.current)}
      className="flex min-h-0 flex-1 flex-col"
    >
      <form
        role="search"
        onSubmit={submit}
        className={cn(
          "flex shrink-0 items-center",
          full && "border-border gap-1 border-b py-3 ps-1 pe-3",
        )}
      >
        {full && close}
        <div
          className={cn(
            "bg-muted flex min-w-0 flex-1 items-center",
            full
              ? "h-11 rounded-lg ps-3 pe-1"
              : "h-[42px] rounded-full ps-4 pe-[3px]",
          )}
        >
          {!full && (
            <Icon icon={Search01Icon} size={18} className="text-faint me-2.5" />
          )}
          <input
            ref={input}
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            maxLength={MAX_QUERY}
            value={text}
            onChange={(event) => {
              voice.stop();
              setText(event.target.value);
            }}
            aria-label={t("search.hint")}
            placeholder={t("search.hint")}
            className={cn(
              "placeholder:text-muted-foreground h-full min-w-0 flex-1 bg-transparent outline-none [&::-webkit-search-cancel-button]:hidden",
              full ? "text-base placeholder:text-sm" : "text-sm",
            )}
          />
          {full && text && (
            <Button
              variant="icon"
              aria-label={t("search.clear")}
              onClick={() => {
                voice.stop();
                setText("");
                input.current?.focus();
              }}
              className={cn("text-muted-foreground", ROUND)}
            >
              <Icon icon={Cancel01Icon} size={16} />
            </Button>
          )}
          {hasVoice(locale) && (
            <Button
              variant="icon"
              aria-label={t(
                listening ? "search.voice.stop" : "search.voice.start",
              )}
              onClick={() => {
                if (listening) return voice.stop();
                setText("");
                voice.start();
              }}
              className={cn(
                "text-muted-foreground",
                ROUND,
                POP,
                listening &&
                  "text-brand before:bg-brand-soft hover:before:bg-brand-soft before:animate-[dot-pulse_1.4s_ease-out_infinite] motion-reduce:before:animate-none",
              )}
            >
              <Icon icon={Mic01Icon} size={18} />
            </Button>
          )}
          {!full && close}
        </div>
      </form>
      <div role="status" className="shrink-0">
        <Collapse show={voice.state !== "idle"}>
          <VoiceLine state={voice.state} full={full} />
        </Collapse>
      </div>
      <div
        className={cn(
          "min-h-0 [scrollbar-width:none] overflow-y-auto",
          full && "flex-1 pb-[env(safe-area-inset-bottom)]",
        )}
      >
        {typing ? (
          <SearchSuggestions
            q={q}
            found={found.data}
            full={full}
            onLeave={leave}
          />
        ) : (
          <SearchStart full={full} onLeave={leave} />
        )}
      </div>
    </div>
  );
}

/** "Speak in English", or why it didn't work. */
function VoiceLine({
  state,
  full,
}: {
  state: ReturnType<typeof useVoice>["state"];
  full: boolean;
}) {
  const t = useT("search.voice");
  // Kept while it closes.
  const [shown, setShown] = useState(state);
  if (state !== "idle" && state !== shown) setShown(state);
  if (shown === "idle") return null;
  const listening = shown === "listening";
  return (
    <p
      className={cn(
        "flex items-center gap-2 pt-3 text-[13px] leading-5",
        full ? "px-4" : "px-4 pb-1",
        listening ? "text-foreground font-medium" : "text-link",
      )}
    >
      <Icon icon={listening ? Mic01Icon : AlertCircleIcon} size={16} />
      {t(shown)}
    </p>
  );
}
