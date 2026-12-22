"use client";

import {
  ArrowLeft02Icon,
  Cancel01Icon,
  Search01Icon,
} from "@hugeicons/core-free-icons";
import {
  useEffect,
  useState,
  type KeyboardEvent,
  type RefObject,
  type SubmitEvent,
} from "react";

import { Glide } from "~/components/glide";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import {
  MAX_QUERY,
  MIN_QUERY,
  useSuggestions,
  useTrending,
} from "~/modules/search/queries";
import type { Suggestions } from "~/modules/search/types";
import { Button } from "~/ui/button";
import { Spinner } from "~/ui/spinner";
import { Icon } from "~/ui/icon";

import { ClearButton, ROUND } from "./clear-button";
import { SearchStart } from "./search-start";
import { SearchSuggestions, SuggestionsSkeleton } from "./search-suggestions";
import { VoiceButton, VoiceStatus, type VoiceField } from "./voice";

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
  mic,
  text,
  setText,
  scope,
  voice,
  search,
  leave,
  onClose,
}: {
  full: boolean;
  input: RefObject<HTMLInputElement | null>;
  mic: RefObject<HTMLButtonElement | null>;
  text: string;
  setText: (text: string) => void;
  scope: (element: HTMLElement | null) => void;
  voice: VoiceField;
  search: (term: string) => void;
  /** Every way to the results ends here: remembered, then closed. */
  leave: (term?: string) => void;
  onClose: () => void;
}) {
  const t = useT();
  // Half a sentence finds nothing: what is said is looked up when it is all said.
  const q = voice.busy ? "" : text.trim();
  const settled = useSettled(q);
  const found = useSuggestions(settled);
  const trending = useTrending();
  const typing = q.length >= MIN_QUERY;
  const answer = stillFits(found.data, q) ? found.data : undefined;
  const loading = !answer && !(found.isError && settled === q);
  // Old suggestions stay while the next load; the skeleton speaks for itself.
  const waiting = found.isFetching && !loading;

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
      className={cn(
        "search-pop",
        full
          ? // As high as the field.
            "before:inset-0 [&>[data-ripple]]:inset-0"
          : ["text-muted-foreground", ROUND],
      )}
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
      ref={scope}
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
          {/* Old suggestions stay while the next load: the magnifier spins. */}
          {waiting ? (
            <Spinner
              size={18}
              className={cn(
                "text-faint",
                full ? "search-unpop absolute -start-6" : "me-2.5",
              )}
            />
          ) : (
            <Icon
              icon={Search01Icon}
              size={18}
              className={cn(
                "text-faint",
                // On phones it gives way to the back arrow.
                full ? "search-unpop absolute -start-6" : "me-2.5",
              )}
            />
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
            />
          )}
          <VoiceButton
            ref={mic}
            voice={voice}
            className={cn(!full && "search-pop")}
          />
          {!full && close}
        </div>
      </form>
      <VoiceStatus
        state={voice.state}
        className={full ? "px-4 pt-1.5" : "px-2"}
      />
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
