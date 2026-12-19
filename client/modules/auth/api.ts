import type { Locale } from "~/i18n/routing";
import { api } from "~/lib/api-client";

import type { Challenge, LoginInput, SignupInput, User } from "./types";

/** Step one: a correct password answers `202` with a challenge, and the code
 * is emailed. No Session yet. */
export function login(input: LoginInput) {
  return api.post<{ challenge: Challenge }>("/auth/login", input);
}

/** Sign-up, step one: always a `202`, even when the email has an account. The
 * User is created once the code is confirmed. */
export function signup(input: SignupInput) {
  return api.post<{ challenge: Challenge }>("/auth/signup", input);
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

/** Telegram's ID token signs in the account that connected it. `401
 * TELEGRAM_NOT_LINKED` when none did, `401 TELEGRAM_AUTH_FAILED` otherwise. */
export function telegramSignIn(idToken: string) {
  return api.post<{ user: User }>("/auth/telegram", { idToken });
}

/** A new code; the old one stops working. `429` before `resendAvailableAt`. */
export function resendCode() {
  return api.post<{ challenge: Challenge }>("/auth/code/resend");
}

/** Always a `202`: the answer never says whether the email has an account. */
export function forgotPassword(input: { email: string }) {
  return api.post<void>("/auth/forgot-password", input);
}

/** Whose password a reset link sets. `404 TOKEN_INVALID_OR_EXPIRED` for a
 * dead link. A POST, so the token stays out of API URLs. */
export function checkResetLink(token: string) {
  return api.post<{ email: string }>("/auth/reset-password/check", { token });
}

/** Sets the password and signs out everywhere, this browser included. */
export function resetPassword(input: { token: string; password: string }) {
  return api.post<void>("/auth/reset-password", input);
}

export function fetchMe(signal?: AbortSignal) {
  return api.get<{ user: User }>("/me", { signal });
}

/** Saves the interface language on the profile. */
export function updateMe(input: { locale: Locale }) {
  return api.patch<{ user: User }>("/me", input);
}

export function logout() {
  return api.post<void>("/auth/logout");
}
