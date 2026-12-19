import { useEffect, useRef, useState } from "react";

import type { Locale } from "~/i18n/routing";
import { api, ApiError } from "~/lib/api-client";

import { canRecord, recordVoice } from "./record-voice";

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
  LANGUAGES[locale] === null ? canRecord() : recognition() !== undefined;

/** `working`: the server is writing down what was said. */
export type VoiceState =
  "idle" | "listening" | "working" | "blocked" | "silent" | "offline" | "busy";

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
  const current = useRef<{ abort: () => void }>(null);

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

  const finish = (next: VoiceState, heard = "") => {
    current.current = null;
    setState(next);
    if (heard) onDone(heard);
  };

  const listen = (lang: string) => {
    const Recognition = recognition();
    if (!Recognition) return;
    const session = new Recognition();
    let heard = "";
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
      finish(heard.trim() ? "idle" : "silent", heard.trim());
    };
    current.current = session;
    setState("listening");
    session.start();
  };

  const record = () => {
    const session = {
      abort: recordVoice(
        (sound) => {
          if (!sound) return finish("silent");
          setState("working");
          api
            .post<{ text: string }>("/search/voice", sound)
            .then(({ text }) => {
              if (current.current !== session) return;
              finish(text ? "idle" : "silent", text);
            })
            .catch((error: unknown) => {
              if (current.current !== session) return;
              const offline = error instanceof ApiError && error.status === 0;
              finish(offline ? "offline" : "busy");
            });
        },
        () => finish("blocked"),
      ),
    };
    current.current = session;
    setState("listening");
  };

  return {
    state,
    stop: () => {
      drop();
      setState("idle");
    },
    start: () => {
      drop();
      const lang = LANGUAGES[locale];
      if (lang) listen(lang);
      else record();
    },
  };
}
