// Written from PRD §7.3. Unknown response fields are ignored.
import type { Locale } from "~/i18n/routing";

export type User = {
  id: string;
  name: string;
  email: string;
  role: "user" | "admin";
  /** Set once the seller request is approved. */
  storeId: string | null;
  avatarUrl: string | null;
  locale: Locale;
  /** When they signed up. */
  createdAt: string;
};

export type LoginInput = { email: string; password: string };
export type SignupInput = LoginInput & { name: string };

/** A pending Sign-in code: `POST /auth/login` and `POST /auth/signup` answer
 * `202 { challenge }`, and `GET /auth/code` reads it back. `two_factor` asks
 * for the authenticator app's code instead of an emailed one (1E). */
export type Challenge = {
  purpose: "sign_in" | "sign_up" | "two_factor";
  email: string;
  codeExpiresAt: string;
  resendAvailableAt: string;
  attemptsLeft: number;
  /** Resends left on this challenge (at most 3). */
  resendsLeft: number;
};

/** `GET /me/security` (PRD §7.3, 8L). */
export type Security = {
  hasPassword: boolean;
  /** A change waiting for its link, while the link works. */
  emailChange: { email: string; expiresAt: string } | null;
  google: boolean;
  telegram: { username: string | null } | null;
  /** `null` while two-factor sign-in is off (1E). */
  twoFactor: { recoveryCodesLeft: number } | null;
  /** The check before payments and account changes: `methods` is empty when
   * the account has neither 2FA nor a passkey. */
  verification: { methods: VerifyMethod[]; verifiedUntil: string | null };
};

/** Ways to pass the check, in the server's order of preference (PRD §5). */
export type VerifyMethod = "passkey" | "app" | "recovery" | "email";

/** `GET /me/passkeys`: one passkey, oldest first. */
export type Passkey = {
  id: string;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
};

/** `GET /me/sessions`: one signed-in device, most recently used first. */
export type MySession = {
  id: string;
  /** "Chrome on Windows". */
  device: string;
  createdAt: string;
  lastUsedAt: string;
  current: boolean;
};

export type ProfileInput = {
  name?: string;
  locale?: Locale;
  avatarUrl?: string | null;
};
