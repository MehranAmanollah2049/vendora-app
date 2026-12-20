"use client";

import { AlertCircleIcon, Mic01Icon } from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import { useRef, useState, type Ref } from "react";

import { Collapse } from "~/components/collapse";
import { useHydrated } from "~/hooks/use-hydrated";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import {
  hasVoice,
  useVoice,
  type Meaning,
  type VoiceState,
} from "~/modules/search/use-voice";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Spinner } from "~/ui/spinner";

import { ROUND } from "./clear-button";

/** Voice for a search field (PRD §4.18): first the `ref` of what is around its
 * `VoiceButton` and `VoiceStatus`, then what those need. `onText` gets the
 * words as they are heard, `onDone` the ones to search for. */
export function useVoiceField({
  onText,
  onDone,
  meaning = "products",
}: {
  onText: (text: string) => void;
  onDone: (text: string) => void;
  meaning?: Meaning;
}) {
  const locale = useLocale() as Locale;
  const around = useRef<HTMLElement>(null);
  // Straight to the styles: many times a second.
  const onLevel = (level: number) =>
    around.current?.style.setProperty("--voice", level.toFixed(2));
  const voice = useVoice({ locale, meaning, onText, onLevel, onDone });
  const listening = voice.state === "listening" || voice.state === "hearing";
  const scope = (element: HTMLElement | null) => {
    around.current = element;
  };
  const field = {
    ...voice,
    listening,
    /** Until it is known what was said. */
    busy: listening || voice.state === "working",
    press: () => {
      onLevel(0);
      onText("");
      voice.press();
    },
  };
  return [scope, field] as const;
}
export type VoiceField = ReturnType<typeof useVoiceField>[1];

/** The microphone: hold it, speak, let go. Not there where the browser can't
 * listen. */
export function VoiceButton({
  voice,
  onPress = voice.press,
  className,
  ref,
}: {
  voice: VoiceField;
  onPress?: () => void;
  className?: string;
  ref?: Ref<HTMLButtonElement>;
}) {
  const t = useT("search.voice");
  const locale = useLocale() as Locale;
  const hydrated = useHydrated();
  const { listening, release } = voice;
  if (hydrated && !hasVoice(locale)) return null;
  return (
    <Button
      ref={ref}
      type="button"
      variant="icon"
      disabled={!hydrated}
      aria-label={t("start")}
      onPointerDown={(event) => {
        if (event.button !== 0 || !hydrated) return;
        // Letting go counts anywhere, also over a panel that just opened.
        const letGo = () => {
          window.removeEventListener("pointerup", letGo);
          window.removeEventListener("pointercancel", letGo);
          release();
        };
        window.addEventListener("pointerup", letGo);
        window.addEventListener("pointercancel", letGo);
        onPress();
      }}
      onKeyDown={(event) => {
        if (event.key !== " " && event.key !== "Enter") return;
        event.preventDefault();
        if (!event.repeat) onPress();
      }}
      onKeyUp={(event) => {
        if (event.key !== " " && event.key !== "Enter") return;
        event.preventDefault();
        release();
      }}
      // Screen readers click without pressing: once to start, once to search.
      onClick={(event) => {
        if (event.detail > 0) return;
        if (listening) release();
        else onPress();
      }}
      // A long press on a phone.
      onContextMenu={(event) => event.preventDefault()}
      className={cn(
        "text-muted-foreground touch-none select-none [-webkit-touch-callout:none]",
        ROUND,
        listening &&
          // Grows and shrinks with the voice; see-through, over the ×.
          "text-brand before:bg-brand/15 hover:before:bg-brand/15 before:scale-[calc(1+var(--voice,0)*.6)] before:transition-[scale,background-color] before:duration-120 motion-reduce:before:scale-100",
        className,
      )}
    >
      <Icon icon={Mic01Icon} size={18} />
    </Button>
  );
}

/** One line that says what it is doing, or why nothing came of it. */
export function VoiceStatus({
  state,
  className,
}: {
  state: VoiceState;
  className?: string;
}) {
  return (
    <div role="status" className="shrink-0">
      <Collapse show={state !== "idle"}>
        <VoiceLine state={state} className={className} />
      </Collapse>
    </div>
  );
}

function VoiceLine({
  state,
  className,
}: {
  state: VoiceState;
  className?: string;
}) {
  const t = useT("search.voice");
  // Kept while it closes.
  const [shown, setShown] = useState(state);
  if (state !== "idle" && state !== shown) setShown(state);
  if (shown === "idle") return null;
  const active = ["hold", "listening", "hearing", "working"].includes(shown);
  return (
    <div
      className={cn(
        "flex min-h-9 items-center gap-2 text-[13px] leading-5",
        active ? "text-foreground font-medium" : "text-link",
        className,
      )}
    >
      {shown === "working" ? (
        <Spinner className="size-4" />
      ) : shown === "hearing" ? (
        <SoundBars />
      ) : (
        <Icon
          icon={active ? Mic01Icon : AlertCircleIcon}
          size={16}
          className="shrink-0"
        />
      )}
      <p className="min-w-0 flex-1 text-start">{t(shown)}</p>
    </div>
  );
}

/** As high as the voice is loud. */
const SoundBars = () => (
  <span aria-hidden className="text-brand flex size-4 items-center gap-0.5">
    {[0.6, 1, 0.75].map((share) => (
      <span
        key={share}
        style={{ scale: `1 calc(.25 + var(--voice, 0) * ${share * 0.75})` }}
        className="h-4 flex-1 rounded-full bg-current transition-[scale] duration-120 motion-reduce:scale-y-75! motion-reduce:transition-none"
      />
    ))}
  </span>
);
