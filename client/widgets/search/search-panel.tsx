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
import { Glide } from "~/components/glide";
import { useRouter } from "~/i18n/navigation";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { startProgress } from "~/lib/progress";
import { cn } from "~/lib/utils";
import {
  MAX_QUERY,
  MIN_QUERY,
  useSuggestions,
  useTrending,
} from "~/modules/search/queries";
import { addRecentSearch } from "~/modules/search/recent-searches";
import type { Suggestions } from "~/modules/search/types";
import { stripFillers } from "~/modules/search/strip-fillers";
import { hasVoice, useVoice } from "~/modules/search/use-voice";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Spinner } from "~/ui/spinner";

import { ClearButton, ROUND } from "./clear-button";
import { resultsPath, SearchStart } from "./search-start";
import { SearchSuggestions, SuggestionsSkeleton } from "./search-suggestions";

const DEBOUNCE_MS = 250;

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

/** Whether an answer can stay while the next one loads: more letters only
 * narrow it down, and fewer still find what it has. */
const stillFits = (
  data: (Suggestions & { q: string }) | undefined,
  q: string,
) =>
  data !== undefined &&
  (q.startsWith(data.q) ||
    (data.q.startsWith(q) &&
      data.products.length + data.categories.length + data.brands.length > 0));

/** What the open search shows: the field, then recent and trending searches,
 * or suggestions while typing. */
export function SearchPanel({
  full,
  input,
  text,
  setText,
  onClose,
}: {
  full: boolean;
  input: RefObject<HTMLInputElement | null>;
  text: string;
  setText: (text: string) => void;
  onClose: () => void;
}) {
  const t = useT();
  const locale = useLocale() as Locale;
  const router = useRouter();
  const canSpeak = hasVoice(locale);
  const q = text.trim();
  const settled = useSettled(q);
  const found = useSuggestions(settled);
  const trending = useTrending();
  const typing = q.length >= MIN_QUERY;
  const answer = stillFits(found.data, q) ? found.data : undefined;
  const loading = !answer && !(found.isError && settled === q);
  // Old suggestions stay while the next load; the skeleton speaks for itself.
  const waiting = found.isFetching && !loading;
  useEffect(() => (waiting ? startProgress() : undefined), [waiting]);

  /** Every way to the results ends here: remembered, then closed. */
  const leave = (term?: string) => {
    if (term) {
      addRecentSearch(term);
      setText(term);
    }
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
  const hearing = listening || voice.state === "working";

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
      className={cn("search-pop", !full && ["text-muted-foreground", ROUND])}
    >
      <Icon
        icon={full ? ArrowLeft02Icon : Cancel01Icon}
        size={full ? 20 : 16}
        flip={full}
      />
    </Button>
  );

  /** Changes with what is under the field, so its height glides. */
  const shown = !typing
    ? `start:${trending.isPending}`
    : loading
      ? "loading"
      : `found:${answer?.q ?? ""}`;
  return (
    <div
      onKeyDown={(event) => onKeyDown(event, input.current)}
      className={cn(
        "search-shape bg-background flex min-h-0 flex-1 flex-col",
        !full && "px-3",
      )}
    >
      <form
        role="search"
        onSubmit={submit}
        className={cn(
          "relative isolate flex shrink-0 items-center",
          full
            ? "border-border gap-1 border-b ps-1 pe-3 pt-[calc(12px+env(safe-area-inset-top))] pb-3"
            : "py-3",
        )}
      >
        {full && close}
        <div
          className={cn(
            "flex min-w-0 flex-1 items-center",
            full
              ? "search-field h-11 rounded-lg ps-3 pe-1"
              : "bg-muted h-[42px] rounded-full ps-4 pe-[3px]",
          )}
        >
          <Icon
            icon={Search01Icon}
            size={18}
            className={cn(
              "text-faint",
              // On phones it gives way to the back arrow.
              full ? "search-unpop absolute -start-6" : "me-2.5",
            )}
          />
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
            aria-label={t("shell.searchHint")}
            placeholder={t("shell.searchHint")}
            className={cn(
              "placeholder:text-muted-foreground h-full min-w-0 flex-1 bg-transparent outline-none [&::-webkit-search-cancel-button]:hidden",
              full ? "text-base placeholder:text-sm" : "text-sm",
            )}
          />
          {full && (
            <ClearButton
              shown={text !== ""}
              onClick={() => {
                voice.stop();
                setText("");
                input.current?.focus();
              }}
              className={cn("search-clear", !canSpeak && "[--to-end:-4px]")}
            />
          )}
          {canSpeak && (
            <Button
              variant="icon"
              aria-label={t(
                hearing ? "search.voice.stop" : "search.voice.start",
              )}
              onClick={() => {
                if (hearing) return voice.stop();
                setText("");
                voice.start();
              }}
              className={cn(
                "text-muted-foreground",
                ROUND,
                "search-pop",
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
        <Glide on={shown}>
          {!typing ? (
            <SearchStart full={full} onLeave={leave} />
          ) : loading ? (
            <SuggestionsSkeleton full={full} />
          ) : (
            <SearchSuggestions
              q={q}
              found={answer}
              full={full}
              onLeave={leave}
            />
          )}
        </Glide>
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
  const failed = shown !== "listening" && shown !== "working";
  return (
    <p
      className={cn(
        "flex items-center gap-2 text-[13px] leading-5",
        full ? "px-4 pt-3" : "px-2 pt-1 pb-1",
        failed ? "text-link" : "text-foreground font-medium",
      )}
    >
      {shown === "working" ? (
        <Spinner className="size-4" />
      ) : (
        <Icon icon={failed ? AlertCircleIcon : Mic01Icon} size={16} />
      )}
      {t(shown)}
    </p>
  );
}
