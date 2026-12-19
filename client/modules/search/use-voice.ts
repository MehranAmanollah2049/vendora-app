import { useEffect, useRef, useState } from "react";

import type { Locale } from "~/i18n/routing";

/** What the browser listens for. Kurdish: no browser recognizes `ckb-IQ`
 * (PRD §4.18), so it has no voice search. */
const LANGUAGES: Record<Locale, string | null> = {
  en: "en-US",
  fa: "fa-IR",
  ar: "ar-IQ",
  ckb: null,
};

// TypeScript's DOM types don't have it: browsers still differ.
type Recognition = {
  lang: string;
  interimResults: boolean;
  onresult: (event: {
    results: ArrayLike<ArrayLike<{ transcript: string }>>;
  }) => void;
  onerror: (event: { error: string }) => void;
  onend: () => void;
  start: () => void;
  abort: () => void;
};

function recognition(): (new () => Recognition) | undefined {
  const own = window as unknown as Record<
    "SpeechRecognition" | "webkitSpeechRecognition",
    (new () => Recognition) | undefined
  >;
  return own.SpeechRecognition ?? own.webkitSpeechRecognition;
}

/** Call it in the browser only. */
export const hasVoice = (locale: Locale) =>
  LANGUAGES[locale] !== null && recognition() !== undefined;

export type VoiceState =
  "idle" | "listening" | "blocked" | "silent" | "offline";

const ERRORS: Record<string, VoiceState> = {
  "not-allowed": "blocked",
  "service-not-allowed": "blocked",
  "audio-capture": "blocked",
  network: "offline",
  aborted: "idle",
};

/** Listens once (PRD §4.18 "Voice search"): `onText` gets the words as they
 * are heard, `onDone` all of them when the person stops. */
export function useVoice(
  locale: Locale,
  onText: (text: string) => void,
  onDone: (text: string) => void,
) {
  const [state, setState] = useState<VoiceState>("idle");
  const current = useRef<Recognition>(null);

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

  return {
    state,
    stop: () => {
      drop();
      setState("idle");
    },
    start: () => {
      const Recognition = recognition();
      const lang = LANGUAGES[locale];
      if (!Recognition || !lang) return;
      drop();
      const session = new Recognition();
      let heard = "";
      const finish = (next: VoiceState) => {
        current.current = null;
        setState(next);
      };
      session.lang = lang;
      session.interimResults = true;
      session.onresult = ({ results }) => {
        if (current.current !== session) return;
        heard = Array.from(results, (r) => r[0]?.transcript ?? "").join("");
        onText(heard);
      };
      session.onerror = ({ error }) => {
        if (current.current === session) finish(ERRORS[error] ?? "silent");
      };
      session.onend = () => {
        if (current.current !== session) return;
        finish(heard.trim() ? "idle" : "silent");
        if (heard.trim()) onDone(heard);
      };
      current.current = session;
      setState("listening");
      session.start();
    },
  };
}
