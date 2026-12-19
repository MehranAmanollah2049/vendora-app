import { api } from "~/lib/api-client";

import type { Challenge, LoginInput, User } from "./types";

/** Step one: a correct password answers `202` with a challenge, and the code
 * is emailed. No Session yet. */
export function login(input: LoginInput) {
  return api.post<{ challenge: Challenge }>("/auth/login", input);
}

/** The live challenge behind the `code_challenge` cookie; `404` when there
 * is none. */
export function getChallenge(signal?: AbortSignal) {
  return api.get<{ challenge: Challenge }>("/auth/code", { signal });
}

/** Step two: the right code signs in. `401 CODE_INVALID` (with
 * `details.attemptsLeft`) or `401 CODE_EXPIRED` otherwise. */
export function verifyCode(code: string) {
  return api.post<{ user: User }>("/auth/code/verify", { code });
}

/** A new code; the old one stops working. `429` before `resendAvailableAt`. */
export function resendCode() {
  return api.post<{ challenge: Challenge }>("/auth/code/resend");
}

export function fetchMe(signal?: AbortSignal) {
  return api.get<{ user: User }>("/me", { signal });
}

export function logout() {
  return api.post<void>("/auth/logout");
}
