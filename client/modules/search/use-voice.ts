import { useEffect, useRef, useState } from "react";

import type { Locale } from "~/i18n/routing";
import { api, ApiError } from "~/lib/api-client";

import { MAX_QUERY } from "./queries";
import { canRecord, recordVoice, watchLevel } from "./record-voice";
import { spokenNumbers } from "./spoken-numbers";
import { stripFillers } from "./strip-fillers";

/** What the browser listens for. Kurdish: no browser recognizes `ckb-IQ`
 * (PRD §4.18), so it is recorded and the server writes it down. */
const LANGUAGES: Record<Locale, string | null> = {
  en: "en-US",
  fa: "fa-IR",
  ar: "ar-IQ",
  ckb: null,
};

// TypeScript's DOM types don't have it: browsers still differ.
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: () => void;
  onspeechstart: () => void;
  onresult: (event: {
    results: ArrayLike<ArrayLike<{ transcript: string }>>;
  }) => void;
  onerror: (event: { error: string }) => void;
  onend: () => void;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

/** How many ways to hear it the browser gives; the server takes as many. */
const GUESSES = 5;
/** Let go this soon, it was a tap. */
const TAP_MS = 500;
/** The last words come this soon after letting go, or never. */
const LAST_WORDS_MS = 3000;
/** A browser that can't start in this time never does. */
const DEAD_MS = 3000;
/** How long a heard word keeps the microphone big. */
const BEAT_MS = 180;

const hasMouse = () => window.matchMedia("(pointer: fine)").matches;

/** What was heard before, going on with `next`; where there are fewer guesses,
 * with the best one. */
const goOn = (before: string[], next: string[]): string[] =>
  Array.from({ length: GUESSES }, (_, i) => {
    const start = (before[i] ?? before[0] ?? "").trim();
    const more = (next[i] ?? next[0] ?? "").trim();
    // Android repeats all of it in every part.
    return more.startsWith(start) ? more : `${start} ${more}`.trim();
  }).filter(Boolean);

function recognition(): (new () => Recognition) | undefined {
  const own = window as unknown as Record<
    "SpeechRecognition" | "webkitSpeechRecognition",
    (new () => Recognition) | undefined
  >;
  return own.SpeechRecognition ?? own.webkitSpeechRecognition;
}

/** Call it in the browser only. */
export const hasVoice = (locale: Locale) =>
  LANGUAGES[locale] === null ? canRecord() : recognition() !== undefined;

/** `hold`: it was tapped, not held. `listening`: nothing said yet; `hearing`:
 * words are coming in; `working`: finding out what was meant. The rest is why
 * nothing came of it: `silent`, nothing was said; `unclear`, it was, but not in
 * words; `unknown`, words the shop has nothing for. */
export type VoiceState =
  | "idle"
  | "hold"
  | "listening"
  | "hearing"
  | "working"
  | "blocked"
  | "silent"
  | "unclear"
  | "unknown"
  | "offline"
  | "busy";

const ERRORS: Record<string, VoiceState> = {
  "not-allowed": "blocked",
  "service-not-allowed": "blocked",
  "audio-capture": "blocked",
  network: "offline",
};

/** What can be meant: something the shop sells, one of its brands or stores, or
 * whatever picks from the guesses, the likeliest first. */
export type Meaning =
  "products" | "brands" | "stores" | ((guesses: string[]) => string);

type Session = { release: () => void; abort: () => void };

/** Listens while the button is held (PRD §4.18 "Voice search"): `onText` gets
 * the words as they are heard, `onLevel` how loud it is (0 to 1), `onDone`
 * what to search for after letting go. */
export function useVoice({
  locale,
  meaning,
  onText,
  onLevel,
  onDone,
}: {
  locale: Locale;
  meaning: Meaning;
  onText: (text: string) => void;
  onLevel: (level: number) => void;
  onDone: (text: string) => void;
}) {
  const [state, setState] = useState<VoiceState>("idle");
  const current = useRef<Session>(null);

  /** Ends it without searching; nothing it still says counts. */
  const drop = () => {
    const old = current.current;
    current.current = null;
    old?.abort();
  };
  useEffect(() => {
    const ref = current;
    return () => {
      const old = ref.current;
      ref.current = null;
      old?.abort();
    };
  }, []);

  const finish = (next: VoiceState) => {
    drop();
    setState(next);
  };

  /** Searches for what the guesses mean, if the shop has it. */
  const understand = (guesses: string[]) => {
    if (typeof meaning === "function") {
      finish("idle");
      onDone(meaning(guesses.map((g) => g.replace(/[.!?؟]+$/, ""))));
      return;
    }
    const session = { release: () => undefined, abort: () => undefined };
    current.current = session;
    setState("working");
    // As words too: "seven" is in a book's title.
    const asked = [
      ...new Set(
        guesses
          .flatMap((guess) => [spokenNumbers(guess), guess])
          .map((guess) => stripFillers(guess, locale)),
      ),
    ];
    const query = asked
      .slice(0, GUESSES)
      .map((guess) => `q=${encodeURIComponent(guess.slice(0, MAX_QUERY))}`);
    if (meaning !== "products") query.push(`in=${meaning}`);
    api
      .get<{ text: string | null }>(`/search/heard?${query.join("&")}`)
      // The results page can still say it.
      .catch(() => ({ text: asked[0]! }))
      .then(({ text }) => {
        if (current.current !== session) return;
        finish(text ? "idle" : "unknown");
        if (text) onDone(text);
        else onText(asked[0]!);
      });
  };

  /** Let go before anything was said: says how it works. */
  const tapped = (heldMs: number) => {
    drop();
    setState(heldMs > DEAD_MS ? "busy" : "hold");
  };

  const listen = (lang: string) => {
    const Recognition = recognition();
    if (!Recognition) return;
    const pressed = performance.now();
    let session: InstanceType<typeof Recognition>;
    let held = true;
    let started = false;
    let spoke = false;
    let before: string[] = [];
    let guesses: string[] = [];
    let timer: ReturnType<typeof setTimeout>;
    let quiet: ReturnType<typeof setTimeout>;
    let unwatch: (() => void) | undefined;

    const handle: Session = {
      release: () => {
        if (!held) return;
        held = false;
        const heldMs = performance.now() - pressed;
        if (!spoke && (!started || heldMs < TAP_MS)) return tapped(heldMs);
        unwatch?.();
        setState("working");
        timer = setTimeout(settle, LAST_WORDS_MS);
        session.stop();
      },
      abort: () => {
        clearTimeout(timer);
        clearTimeout(quiet);
        unwatch?.();
        session.abort();
      },
    };
    const mine = () => current.current === handle;
    const settle = () => {
      if (!mine()) return;
      drop();
      const heard = goOn(before, guesses);
      if (heard.length > 0) understand(heard);
      else finish(spoke ? "unclear" : "silent");
    };
    const hearing = () => {
      if (!mine()) return;
      spoke = true;
      if (held) setState("hearing");
    };
    /** Every word moves it, where the sound itself can't be measured. */
    const beat = () => {
      if (unwatch || !held) return;
      onLevel(1);
      clearTimeout(quiet);
      quiet = setTimeout(() => onLevel(0), BEAT_MS);
    };

    const begin = () => {
      const began = performance.now();
      session = new Recognition();
      session.lang = lang;
      // Through pauses, as long as the button is held.
      session.continuous = true;
      session.interimResults = true;
      session.maxAlternatives = GUESSES;
      session.onstart = () => {
        started = true;
        // Only now, so the browser asks for the microphone once. Phones give
        // it to one listener at a time: there it would stop hearing.
        if (mine() && held && !unwatch && canRecord() && hasMouse()) {
          unwatch = watchLevel(onLevel);
        }
      };
      session.onspeechstart = hearing;
      session.onresult = ({ results }) => {
        if (!mine()) return;
        hearing();
        beat();
        guesses = Array.from(results, (part) =>
          Array.from(part, (guess) => guess.transcript),
        ).reduce<string[]>(goOn, []);
        const [best] = goOn(before, guesses);
        if (best) onText(spokenNumbers(best));
      };
      session.onerror = ({ error }) => {
        // The others just end it.
        const why = ERRORS[error];
        if (mine() && why) finish(why);
      };
      session.onend = () => {
        if (!mine()) return;
        if (!held) return settle();
        // Some end at a pause all the same; at once means it doesn't work.
        if (performance.now() - began < TAP_MS) return finish("busy");
        before = goOn(before, guesses);
        guesses = [];
        begin();
      };
      session.start();
    };
    current.current = handle;
    setState("listening");
    begin();
  };

  const record = () => {
    const pressed = performance.now();
    let started = false;
    let spoke = false;
    const recording = recordVoice({
      onStart: () => {
        started = true;
      },
      onSpeech: () => {
        spoke = true;
        setState("hearing");
      },
      onLevel,
      onDone: (sound) => {
        if (!sound) return finish("silent");
        setState("working");
        api
          .post<{ text: string }>("/search/voice", sound)
          .then(({ text }) => {
            if (current.current !== handle) return;
            if (!text) return finish("unclear");
            onText(spokenNumbers(text));
            understand([text]);
          })
          .catch((error: unknown) => {
            if (current.current !== handle) return;
            const offline = error instanceof ApiError && error.status === 0;
            finish(offline ? "offline" : "busy");
          });
      },
      onBlocked: () => finish("blocked"),
    });
    const handle: Session = {
      release: () => {
        const heldMs = performance.now() - pressed;
        if (!spoke && (!started || heldMs < TAP_MS)) return tapped(heldMs);
        recording.finish();
      },
      abort: recording.abort,
    };
    current.current = handle;
    setState("listening");
  };

  return {
    state,
    /** Ends it without searching. */
    stop: () => {
      drop();
      setState("idle");
    },
    press: () => {
      drop();
      const lang = LANGUAGES[locale];
      if (lang) listen(lang);
      else record();
    },
    release: () => current.current?.release(),
  };
}
