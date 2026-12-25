# Phase 13: Deploy

> **Goal:** both apps live on Vercel for $0, with preview links on every PR and a verified production.
> **PRD:** §15, §15.3, §16.2, §16.3.

---

## Task 13A: Server on Vercel

Branch `chore/13a-deploy-server` · PR `Server on Vercel`

- [x] **13A.1** `owner`: Vercel CLI login or a scoped token.
- [x] **13A.2** `repo`: Vercel project `vendora-server` from `server/`; MongoDB Atlas M0 and Vercel Blob; env vars set (`APP_URL` = the client's production URL).
- [x] **13A.3** `server`: Drivers for production: `STORAGE_DRIVER=vercel-blob`, `MAIL_DRIVER=smtp`, `REALTIME_DRIVER=pusher`, `JOB_DRIVER=qstash`, `PAYMENT_DRIVER=mockgateway`; `/api/v1/health` green.
- [x] **13A.4** `owner`: The keys from 0H as Vercel env vars of `vendora-server`, marked Sensitive, for Production only (exact steps from Claude). Same values as local, except: four **new** random own secrets (guide A), `COOKIE_SECURE=true`, `SEED_ADMIN_*` not the defaults, `SERVER_URL=https://<server>`, and `NOMINATIM_USER_AGENT` with the production URL. What changes in each service's own dashboard is 13C.
- [ ] **13A.5** `owner`: Before launch, replace every key that was pasted into a chat during 0H (Gmail, Google, Telegram, Pusher, QStash, MockGateway key and password, Gemini) and update the local env files too.

**Done when:** the production health URL returns `api: up, db: up`.

---

## Task 13B: Client on Vercel

Branch `chore/13b-deploy-client` · PR `Client on Vercel`

- [x] **13B.1** `repo`: Vercel project `vendora-store-app` from `client/` (taken: `vendora-project-app`, then `vendora-store-practice-app`), `API_URL` and `NEXT_PUBLIC_APP_URL` set, plus the two `NEXT_PUBLIC_PUSHER_*` and two `NEXT_PUBLIC_TELEGRAM_*` values from 0H (public by design; never a secret here); Vercel GitHub integration for both projects.
- [x] **13B.2** `repo`: Previews use their own database; README shows the production URLs.

**Done when:** a PR gets preview links and production loads the home page.

---

## Task 13C: Outside services in production

Branch `chore/13c-outside-services` · PR `Outside services set up for production`

Needs both production URLs, so it comes after 13A and 13B. A task that adds an outside service, or a setting that differs in production, adds its row here.

- [x] **13C.1** `owner`: Change each service's dashboard (exact steps from Claude):

  | Service     | Change for production                                                                                                                                                                                                       | Works when                                                 |
  | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
  | Google      | OAuth client: add the origin `https://<client>` and the redirect URI `https://<client>/api/v1/auth/google/callback`; consent screen from Testing to **In production**, or only test users can sign in                       | a Google account that isn't a test user signs in           |
  | Telegram    | BotFather → Login Widget: **Trusted Origins** `https://<client>`, **Redirect URIs** the 8 pages with the button (PRD §5, Telegram setup). Never tried before this task, because BotFather refuses localhost (ADR 0002)      | see 13C.2                                                  |
  | MockGateway | Redirect URL → `https://<client>/checkout/result`; webhook URL → `https://<server>/api/v1/webhooks/mockgateway`, same `X-API-Key` header. Local card payments then get no webhook: make a second gateway if both are needed | a test card payment's webhook arrives                      |
  | QStash      | Nothing in its console; it calls back `SERVER_URL`, which must be the public server address                                                                                                                                 | an auto-process step moves an item on                      |
  | Pusher      | Same app as local (owner, 2026-12-19): both share its daily limit, and because demo ids are the same in both, a local event can make an open production page refetch. Harmless (events carry no data)                       | a page updates without a refresh                           |
  | Gmail       | Nothing                                                                                                                                                                                                                     | a sign-up code arrives, its links open the production site |
  | Gemini      | Nothing                                                                                                                                                                                                                     | Translate all answers                                      |
  | Nominatim   | Nothing                                                                                                                                                                                                                     | an address search answers                                  |

- [ ] **13C.2** `repo`: First real Telegram sign-in: connect Telegram in the profile (8L), sign out, sign in with it, on desktop, on a phone and from `/fa/login`. If the popup refuses a page, add that page's full URL to Redirect URIs.

**Done when:** every "Works when" has been seen on production.

---

## Task 13D: Verify and hand off

Branch `chore/13d-verify` · PR `Production verification`

- [ ] **13D.1** `repo`: Seed production (done 2026-12-25: the seed now drops collections one by one, since Atlas's readWrite user may not drop the database), run the demo tour end to end (sign in, buy, ship, review, approve), emails arrive with production links.
- [x] **13D.2** `docs`: Owner handoff notes (logins, how to reset the demo, where each credential lives): README, Production.
- [x] **13D.3** `repo`: The admin's "Reset demo data" runs out of time on production (re-uploading 910 photos takes about 15 minutes). Make it a QStash job, or skip photos already in Blob. Done: the reset uploads only the photos storage doesn't have.
- [ ] **13D.4** `server`: Check that production sees each visitor's own IP behind the client's `/api` rewrite (security audit, 2026-12-25): sign in from two networks and compare the `ip` of the two new `sessions` documents. If both show a Vercel address, every per-IP limit is shared by all visitors (one person could block sign-in for everyone): read the visitor's IP from Vercel's header instead of `TRUST_PROXY`.

**Done when:** the owner runs the demo tour on production without help.
