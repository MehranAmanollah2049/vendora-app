# Phase 01: Auth pages

> **Goal:** people can sign up, sign in (password + code, Google, Telegram) and reset their password, on pages that match the approved auth design, with the approved emails.
> **PRD:** §5, §6, §12.9, §4.19 (Emails), §13.2.
> Port inventory-app's auth (server `modules/auth`, client `modules/auth`) and change only what §5 lists.

---

## Task 1A: Sign in and sign-in code

Branch `feat/1a-sign-in` · PR `Sign in with password and sign-in code`

Boards: `Auth`, `AuthCode`, `MobileAuth`, `MobileAuthCode`, `Email`, `MobileEmailSignInCode`

- [x] **1A.1** `server`: Port the auth core: User + auth collections, sessions, JWT + refresh rotation, CSRF, rate limits, `POST /auth/login` → code challenge → `POST /auth/code/verify`, `GET /me`, sign out; seeded users can sign in.
- [x] **1A.2** `server`: Email layout + **sign-in code email** (§4.19, links and sender from `APP_URL`), console driver locally, plus the Gmail `smtp` driver (keys from 0H).
- [x] **1A.3** `client`: `/login` and `/sign-in-code`: the desktop store panel with the fixed tile wall, the form side, the phone layout with the bottom bar; `useMe()`, `proxy.ts` redirects, `returnTo`.

**Done when:** `user@example.com` signs in with the code printed in the server terminal and lands back where they started; wrong code shakes and counts down tries.

---

## Task 1B: Sign up

Branch `feat/1b-sign-up` · PR `Sign up with email code`

Boards: `AuthSignup`, `AuthCode`, `MobileAuth`, `MobileAuthCode`

- [x] **1B.1** `server`: Sign-up with a code (no user until confirmed, no email enumeration).
- [x] **1B.2** `client`: `/signup` with the strength bars and hint, then the code screen.

**Done when:** a new account is created only after the code; the new user is signed in.

---

## Task 1C: Google and Telegram

Branch `feat/1c-social-sign-in` · PR `Google and Telegram sign-in`

Boards: `Auth`, `AuthSignup`, `MobileAuth`

- [x] **1C.1** `owner`: Google OAuth client and Telegram bot: keys come from 0H. BotFather refused `localhost`; the owner tests Telegram in production instead of through a tunnel (13C, 2026-12-19).
- [x] **1C.2** `server`: Google (PKCE, server side) as inventory-app; Telegram with its current login library, whose ID token the server checks (ADR 0002).
- [x] **1C.3** `client`: The real-logo buttons, Telegram tooltip, error states.

**Done when:** both buttons sign in a seeded account that connected them (Telegram: by tests here, live in 13C); a new Google user gets role `user`.

---

## Task 1D: Forgot and reset password

Branch `feat/1d-reset-password` · PR `Forgot and reset password`

Boards: `Auth` (forgot step), `AuthReset`, `AuthResetDone`, `AuthLinkExpired`, `MobileAuthReset`, `MobileAuthLinkExpired`, `EmailPasswordReset`

- [x] **1D.1** `server`: Forgot (never reveals the account), 30-minute single-use link, reset revokes all sessions; the **reset email** (§4.19).
- [x] **1D.2** `client`: `/forgot-password`, **Set a new password**, **Password changed**, **Link expired** ("Send a new link"); phone buttons in the bottom bar.

**Done when:** the full reset loop works from the console email; an old or used link shows Link expired.

---

## Task 1E: Two-factor sign-in and passkeys

Branch `feat/1e-two-factor-passkeys` · PR `Add authenticator-app two-factor sign-in and passkeys`

Boards: `AuthCode`, `MobileAuthCode`, `Auth`, `MobileAuth`, `AccountProfile`, `MobileAccountProfile` (start from these). New boards, approved by the owner 2026-12-25: `AccountSecurity`, `AccountTwoFactorManage`, `AccountTwoFactorSetup`, `AccountRecoveryCodes`, `AccountPasskeys`, `AccountAddPasskey`, `VerifySheet`, `VerifySheetCode`, `AuthPasskey`, `AuthTwoFactor`, `AuthRecoveryCode` + their `Mobile…`. Owner rules from that review: two-factor sign-in and passkeys are separate rows, each with its own dialog; the passkey prompt starts by itself (no button) and is the only centered block; a passkey means face or fingerprint. Known limit: the web can't demand a biometric (WebAuthn only asks the device to check the person), so a device with no fingerprint reader or face camera, or one whose scan fails, may offer its own PIN instead; devices without a built-in check never show passkeys at all.

Owner decision 2026-12-25: 2FA and passkeys ship together in one task and one PR, UI included. No outside account or credential is needed (PRD §15.3 unchanged).

Owner decision 2026-12-25 (step-up): with 2FA or a passkey on, they also guard sensitive actions, not only sign-in: payments (checkout, paying an order, wallet top-up), seller withdrawals, profile changes, seller store settings and admin settings, and nowhere else. One check lasts 5 minutes (changed from 10 the same day); one method is enough (passkey first, hidden on devices that can't use one, then the app code, then a recovery code; passkey-only accounts may use an emailed code). Rules in PRD §5.

- [x] **1E.1** `docs`: PRD §5 (flows and rules), §7 (endpoints, `Challenge.purpose` gains `two_factor`), §3 (User fields), §15 (`TOTP_ENCRYPTION_KEY`, `WEBAUTHN_RP_ID`, `WEBAUTHN_ORIGIN`), §12.0 (new boards); an ADR for the passkey domain lock (ADR 0003).
- [x] **1E.2** `server`: **Authenticator app (TOTP)**: setup (secret encrypted at rest, QR `otpauth://` URI), confirm with one code, disable (behind the check of 1E.8), 10 single-use hashed **recovery codes** (show once, regenerate). When it is on, password, Google and Telegram sign-ins all end on the app-code step instead of the emailed code. Rate limits like the Sign-in code; `security` notifications (§4.19) for on, off, and a recovery code used.
- [x] **1E.3** `server`: **Passkeys (WebAuthn)**: register, list, rename and remove passkeys (`@simplewebauthn/server`); **passwordless sign-in with a passkey** that skips the password and the second step (a passkey is already two factors); `security` notifications for passkey added and removed. Signing in with a passkey creates a session per device like the other sign-ins.
- [x] **1E.4** `client`: Profile → **Security** card: turn 2FA on (QR + manual key, confirm code, recovery codes with copy / download), off, regenerate codes; the passkeys list with Add, rename and remove. Phone: full-screen flows with the pinned button (§14).
- [x] **1E.5** `client`: Auth pages: **"Sign in with a passkey"** on `/login` (and passkey autofill on the email field), the **app-code step** reusing the 6-box code screen, plus a "Use a recovery code" link and its screen; all 4 locales, RTL.
- [x] **1E.6** `seed`: a demo user with 2FA on (known secret listed in the README) so the flow can be tried locally.
- [x] **1E.8** `server`: **the check before sensitive actions** (`requireVerified`, `Session.verifiedAt`, `/me/verify*`): `403 VERIFICATION_REQUIRED` with the methods on the routes of the owner decision above; `GET /me/security` says which methods and until when.
- [x] **1E.9** `client`: the **verify sheet** (board `VerifySheet`): opens on `VERIFICATION_REQUIRED` anywhere (checkout, wallet, withdrawals, profile, store and admin settings), offers the methods in order (passkey only where the device supports it), then repeats the request; the Google connect button checks first (`?google=verify`).
- [x] **1E.10** `client`: when adding a passkey is cancelled, the dialog explains instead: the phone couldn't save it; on iPhone turn on iCloud Keychain or pick a passkey app (Settings → General → AutoFill & Passwords), or use an authenticator app (owner, 2026-12-30: iCloud doesn't work in Iran, and iOS reports a missing Keychain as a cancel). Text only; the flow is unchanged.
- [x] **1E.7** `owner`: add `TOTP_ENCRYPTION_KEY` (Claude generates it), `WEBAUTHN_RP_ID` and `WEBAUTHN_ORIGIN` to the production server env, if Claude can't set them; exact clicks given then.

Known limit: a passkey is tied to the domain it was made on, so passkeys work on `localhost` and production but not on Vercel preview URLs, and a later domain change makes users create new ones.

**Done when:** a user turns 2FA on, signs in with password + app code, and gets in with a recovery code after "losing" the phone; a Google sign-in on that account also asks for the app code; a user adds a passkey in Profile and signs in from `/login` with it alone. Checked at 1440px and 390px, in English and Persian (RTL).
