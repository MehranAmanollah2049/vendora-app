import { useEffect, useRef, useState } from "react";

import { ApiError } from "~/lib/api-client";

import { markPasskeysUnsupported } from "./use-passkey-support";

/** Why a passkey step failed, for a message the person understands. */
export type PasskeyFailure =
  | { key: "cancelled" }
  | { key: "exists" }
  | { key: "domain" }
  | { key: "rejected" }
  | { key: "network" }
  | { key: "generic" }
  | { key: "rate"; minutes: number };

/** `null`: nothing to say (a newer attempt replaced this one). */
export function passkeyFailure(error: unknown): PasskeyFailure | null {
  if (error instanceof ApiError) {
    if (error.code === "RATE_LIMITED") {
      return {
        key: "rate",
        minutes: Math.ceil((error.retryAfterSeconds ?? 60) / 60),
      };
    }
    if (error.status === 0) return { key: "network" };
    if (error.code === "PASSKEY_FAILED") return { key: "rejected" };
    if (error.status === 409) return { key: "exists" };
    return { key: "generic" };
  }
  const name = error instanceof Error ? error.name : "";
  if (name === "AbortError") return null;
  // Cancelled on the device, or (iOS) the prompt needs a tap to open.
  if (name === "NotAllowedError") return { key: "cancelled" };
  if (name === "InvalidStateError") return { key: "exists" };
  if (name === "SecurityError") return { key: "domain" };
  if (name === "NotSupportedError") {
    // Not a message: every passkey control hides or disables itself.
    markPasskeysUnsupported();
    return null;
  }
  return { key: "generic" };
}

/** `tap`: waiting for a tap (iOS opens the prompt only right after one, or
 * the person cancelled). */
export type CeremonyStep = "loading" | "wait" | "tap" | "ok" | "fail";

/** A challenge lives 5 minutes on the server; renewed a little before. */
const FRESH_MS = 4 * 60 * 1000;
/** Whether fetched options are too old to use. */
const stale = (at: number) => Date.now() - at > FRESH_MS;
/** How long the green check shows before moving on. */
const DONE_MS = 650;

/**
 * One passkey prompt (adding one, the check, signing in). The options are
 * fetched ahead, so `start` opens the device's prompt at once, with no wait
 * in between: iOS Safari opens it only straight after a tap. With `auto` it
 * also tries by itself; where the device refuses that, it waits for a tap.
 */
export function usePasskeyCeremony<O, R>({
  options,
  run,
  onDone,
  auto,
}: {
  options: () => Promise<O>;
  run: (options: O) => Promise<R>;
  onDone: (result: R) => void;
  auto: boolean;
}) {
  const [step, setStep] = useState<CeremonyStep>(auto ? "loading" : "tap");
  const [failure, setFailure] = useState<PasskeyFailure>();
  const ready = useRef<{ options: O; at: number } | null>(null);
  const busy = useRef(false);
  const live = useRef(true);

  const fail = (error: unknown) => {
    const why = passkeyFailure(error);
    if (!why || !live.current) return;
    setFailure(why);
    setStep(why.key === "cancelled" ? "tap" : "fail");
  };

  const prepare = async () => {
    const fetched = await options();
    ready.current = { options: fetched, at: Date.now() };
  };

  const start = () => {
    if (busy.current) return;
    const held = ready.current;
    if (!held || stale(held.at)) {
      // Nothing fresh at hand: fetch, then open (may need one more tap).
      setStep("loading");
      busy.current = true;
      prepare().then(
        () => {
          busy.current = false;
          start();
        },
        (error: unknown) => {
          busy.current = false;
          fail(error);
        },
      );
      return;
    }
    ready.current = null;
    busy.current = true;
    setStep("wait");
    setFailure(undefined);
    run(held.options).then(
      (result) => {
        busy.current = false;
        if (!live.current) return;
        setStep("ok");
        setTimeout(() => live.current && onDone(result), DONE_MS);
      },
      (error: unknown) => {
        busy.current = false;
        fail(error);
        // A challenge works once: the next one is ready for the tap.
        prepare().catch(() => undefined);
      },
    );
  };

  useEffect(() => {
    live.current = true;
    prepare().then(
      () => auto && live.current && start(),
      (error: unknown) => fail(error),
    );
    return () => {
      live.current = false;
    };
    // Once per prompt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { step, failure, start };
}
