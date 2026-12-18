# Phase 01: Auth pages

> **Goal:** people can sign up, sign in (password + code, Google, Telegram) and reset their password, on pages that match the approved auth design, with the approved emails.
> **PRD:** §5, §6, §12.9, §4.19 (Emails), §13.2.
> Port inventory-app's auth (server `modules/auth`, client `modules/auth`) and change only what §5 lists.

---

## Task 1A: Sign in and sign-in code

Branch `feat/1a-sign-in` · PR `Sign in with password and sign-in code`

Boards: `Auth`, `AuthCode`, `MobileAuth`, `MobileAuthCode`, `Email`, `MobileEmailSignInCode`

- [ ] **1A.1** `server`: Port the auth core: User + auth collections, sessions, JWT + refresh rotation, CSRF, rate limits, `POST /auth/login` → code challenge → `POST /auth/login/verify`, `GET /me`, sign out; seeded users can sign in.
- [ ] **1A.2** `server`: Email layout + **sign-in code email** (§4.19, links and sender from `APP_URL`), console driver locally, plus the Gmail `smtp` driver (keys from 0H).
- [ ] **1A.3** `client`: `/login` and `/sign-in-code`: the desktop store panel with the fixed tile wall, the form side, the phone layout with the bottom bar; `useMe()`, `proxy.ts` redirects, `returnTo`.

**Done when:** `user@example.com` signs in with the code printed in the server terminal and lands back where they started; wrong code shakes and counts down tries.

---

## Task 1B: Sign up

Branch `feat/1b-sign-up` · PR `Sign up with email code`

Boards: `AuthSignup`, `AuthCode`, `MobileAuth`, `MobileAuthCode`

- [ ] **1B.1** `server`: Sign-up with a code (no user until confirmed, no email enumeration).
- [ ] **1B.2** `client`: `/signup` with the strength bars and hint, then the code screen.

**Done when:** a new account is created only after the code; the new user is signed in.

---

## Task 1C: Google and Telegram

Branch `feat/1c-social-sign-in` · PR `Google and Telegram sign-in`

Boards: `Auth`, `AuthSignup`, `MobileAuth`

- [ ] **1C.1** `owner`: Google OAuth client and Telegram bot: keys come from 0H; only the HTTPS tunnel for Telegram is left if BotFather refused `localhost`.
- [ ] **1C.2** `server`: Google (PKCE, server side) and Telegram (Login Widget check) as inventory-app. Check first: Telegram archived the widget docs as legacy; its current login library returns an ID token checked against the bot's Client ID. Use that one if the legacy popup no longer works, and update §5.
- [ ] **1C.3** `client`: The real-logo buttons, Telegram tooltip, error states.

**Done when:** both buttons sign in a seeded account that connected them; a new Google user gets role `user`.

---

## Task 1D: Forgot and reset password

Branch `feat/1d-reset-password` · PR `Forgot and reset password`

Boards: `Auth` (forgot step), `AuthReset`, `AuthResetDone`, `AuthLinkExpired`, `MobileAuthReset`, `MobileAuthLinkExpired`, `EmailPasswordReset`

- [ ] **1D.1** `server`: Forgot (never reveals the account), 30-minute single-use link, reset revokes all sessions; the **reset email** (§4.19).
- [ ] **1D.2** `client`: `/forgot-password`, **Set a new password**, **Password changed**, **Link expired** ("Send a new link"); phone buttons in the bottom bar.

**Done when:** the full reset loop works from the console email; an old or used link shows Link expired.
