import { api } from "~/lib/api-client";

import type {
  AuthenticationResponseJSON,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RegistrationResponseJSON,
} from "@simplewebauthn/browser";

import type {
  Challenge,
  LoginInput,
  MySession,
  Passkey,
  ProfileInput,
  Security,
  SignupInput,
  User,
} from "./types";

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

/** A recovery code instead of the app's code, on a `two_factor` challenge.
 * The same tries as `verifyCode`. */
export function verifyRecoveryCode(recoveryCode: string) {
  return api.post<{ user: User }>("/auth/code/recovery", { recoveryCode });
}

/** Telegram's ID token signs in the account that connected it. `401
 * TELEGRAM_NOT_LINKED` when none did, `401 TELEGRAM_AUTH_FAILED` otherwise.
 * With 2FA on, a `202` challenge for the app's code instead. */
export function telegramSignIn(idToken: string) {
  return api.post<{ user: User } | { challenge: Challenge }>("/auth/telegram", {
    idToken,
  });
}

/** Passkey sign-in, no account named: the options, then the device's answer. */
export function passkeySignInOptions() {
  return api.post<{ options: PublicKeyCredentialRequestOptionsJSON }>(
    "/auth/passkey/options",
  );
}

export function passkeySignIn(response: AuthenticationResponseJSON) {
  return api.post<{ user: User }>("/auth/passkey", { response });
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

/** Saves the profile: any of name, language and photo. */
export function updateMe(input: ProfileInput) {
  return api.patch<{ user: User }>("/me", input);
}

/** Stores a photo; `PATCH /me { avatarUrl }` then puts it on the profile. */
export function uploadAvatar(file: File) {
  return api.upload<{ url: string }>("/uploads/images?kind=avatar", file);
}

export function fetchSecurity(signal?: AbortSignal) {
  return api.get<Security>("/me/security", { signal });
}

/** Other devices are signed out; this one stays. */
export function changePassword(input: {
  currentPassword: string;
  newPassword: string;
}) {
  return api.patch<void>("/me/password", input);
}

/** Emails a confirm link to the new address. */
export function changeEmail(newEmail: string) {
  return api.post<{ emailChange: Security["emailChange"] }>("/me/email", {
    newEmail,
  });
}

/** The emailed link: the pending address becomes the account's email. */
export function verifyEmail(token: string) {
  return api.post<{ email: string }>("/auth/verify-email", { token });
}

export function fetchSessions(signal?: AbortSignal) {
  return api.get<MySession[]>("/me/sessions", { signal });
}

export function endSession(id: string) {
  return api.delete<void>(`/me/sessions/${id}`);
}

/** Every device but this one. */
export function logoutOthers() {
  return api.post<void>("/auth/logout-all");
}

export function connectTelegram(idToken: string) {
  return api.post<void>("/me/telegram", { idToken });
}

export function disconnect(provider: "google" | "telegram") {
  return api.delete<void>(`/me/${provider}`);
}

export function logout() {
  return api.post<void>("/auth/logout");
}

/** The check before payments and account changes (PRD §5): the app's or the
 * emailed code. */
export function verifyWithCode(code: string) {
  return api.post<{ verifiedUntil: string }>("/me/verify", { code });
}

export function verifyWithRecoveryCode(recoveryCode: string) {
  return api.post<{ verifiedUntil: string }>("/me/verify/recovery", {
    recoveryCode,
  });
}

/** Emails a code; only for an account whose only method is a passkey. */
export function sendVerifyEmail() {
  return api.post<{ challenge: Challenge }>("/me/verify/email");
}

export function verifyPasskeyOptions() {
  return api.post<{ options: PublicKeyCredentialRequestOptionsJSON }>(
    "/me/verify/passkey/options",
  );
}

export function verifyWithPasskey(response: AuthenticationResponseJSON) {
  return api.post<{ verifiedUntil: string }>("/me/verify/passkey", {
    response,
  });
}

/** A new (unconfirmed) authenticator key; `409` while 2FA is on. */
export function startTwoFactorSetup() {
  return api.post<{ secret: string; uri: string }>("/me/two-factor/setup");
}

/** Turns 2FA on with the app's first code; `422` for a wrong one. */
export function enableTwoFactor(code: string) {
  return api.post<{ recoveryCodes: string[] }>("/me/two-factor", { code });
}

export function disableTwoFactor() {
  return api.post<void>("/me/two-factor/disable");
}

/** New recovery codes; the old ones stop working. */
export function newRecoveryCodes() {
  return api.post<{ recoveryCodes: string[] }>("/me/two-factor/recovery-codes");
}

export function fetchPasskeys(signal?: AbortSignal) {
  return api.get<Passkey[]>("/me/passkeys", { signal });
}

export function passkeyOptions() {
  return api.post<{ options: PublicKeyCredentialCreationOptionsJSON }>(
    "/me/passkeys/options",
  );
}

export function addPasskey(response: RegistrationResponseJSON) {
  return api.post<Passkey>("/me/passkeys", { response });
}

export function renamePasskey(input: { id: string; name: string }) {
  return api.patch<Passkey>(`/me/passkeys/${input.id}`, { name: input.name });
}

export function removePasskey(id: string) {
  return api.delete<void>(`/me/passkeys/${id}`);
}
