# Phase 13: Deploy

> **Goal:** both apps live on Vercel for $0, with preview links on every PR and a verified production.
> **PRD:** §15, §15.3, §16.2, §16.3.

---

## Task 13A: Server on Vercel

Branch `chore/13a-deploy-server` · PR `Server on Vercel`

- [ ] **13A.1** `owner`: Vercel CLI login or a scoped token.
- [ ] **13A.2** `repo`: Vercel project `vendora-server` from `server/`; MongoDB Atlas M0 and Vercel Blob; env vars set (`APP_URL` = the client's production URL).
- [ ] **13A.3** `server`: Drivers for production: `STORAGE_DRIVER=vercel-blob`, `MAIL_DRIVER=smtp`, `REALTIME_DRIVER=pusher`, `JOB_DRIVER=qstash`, `PAYMENT_DRIVER=mockgateway`, `TRANSLATE_DRIVER=gemini`; `/api/v1/health` green.
- [ ] **13A.4** `owner`: The keys from 0H, per service (exact steps from Claude). Enter them as Vercel env vars of `vendora-server`, marked Sensitive, for Production only:

  | Service     | In production                                                                                                                                                                                                                                  |
  | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | Own secrets | Four **new** random values (guide A), never the local ones; `COOKIE_SECURE=true`; `SEED_ADMIN_*` not the defaults                                                                                                                              |
  | Gmail       | Same account                                                                                                                                                                                                                                   |
  | Google      | Add the client's production origin and `https://<client>/api/v1/auth/google/callback` to the OAuth client; consent screen from Testing to **In production**, or only test users can sign in                                                    |
  | Telegram    | BotFather → Login Widget → add `https://<client>` to Allowed URLs                                                                                                                                                                              |
  | Pusher      | Same app as local (owner, 2026-12-19): both share its daily limit, and because demo ids are the same in both, a local event can make an open production page refetch. Harmless (events carry no data); make a second app if it gets in the way |
  | QStash      | Same keys; `SERVER_URL=https://<server>` must be the public server address, which QStash calls back                                                                                                                                            |
  | MockGateway | Redirect URL → `https://<client>/checkout/result`; webhook URL → `https://<server>/api/v1/webhooks/mockgateway`, same `X-API-Key` header. Local card payments then get no webhook: make a second gateway if both are needed                    |
  | Gemini      | Same key                                                                                                                                                                                                                                       |
  | Nominatim   | `NOMINATIM_USER_AGENT` with the production URL                                                                                                                                                                                                 |

- [ ] **13A.5** `owner`: Before launch, replace every key that was pasted into a chat during 0H (Gmail, Google, Telegram, Pusher, QStash, MockGateway key and password, Gemini) and update the local env files too.

**Done when:** the production health URL returns `api: up, db: up`.

---

## Task 13B: Client on Vercel

Branch `chore/13b-deploy-client` · PR `Client on Vercel`

- [ ] **13B.1** `repo`: Vercel project `vendora-client` from `client/`, `API_URL` and `NEXT_PUBLIC_APP_URL` set, plus the two `NEXT_PUBLIC_PUSHER_*` and two `NEXT_PUBLIC_TELEGRAM_*` values from 0H (public by design; never a secret here); Vercel GitHub integration for both projects.
- [ ] **13B.2** `repo`: Previews use their own database; README shows the production URLs.

**Done when:** a PR gets preview links and production loads the home page.

---

## Task 13C: Verify and hand off

Branch `chore/13c-verify` · PR `Production verification`

- [ ] **13C.1** `repo`: Seed production, run the demo tour end to end (sign in, buy, ship, review, approve), emails arrive with production links. Each key is seen working: Google and Telegram sign-in, a card payment whose webhook arrives, a live Pusher update, an auto-process step through QStash, Translate all.
- [ ] **13C.2** `docs`: Owner handoff notes (logins, how to reset the demo, where each credential lives).

**Done when:** the owner runs the demo tour on production without help.
