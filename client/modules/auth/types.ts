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
 * `202 { challenge }`, and `GET /auth/code` reads it back. */
export type Challenge = {
  purpose: "sign_in" | "sign_up";
  email: string;
  codeExpiresAt: string;
  resendAvailableAt: string;
  attemptsLeft: number;
  /** Resends left on this challenge (at most 3). */
  resendsLeft: number;
};
