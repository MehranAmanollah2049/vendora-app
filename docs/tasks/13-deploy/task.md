# Phase 13: Deploy

> **Goal:** both apps live on Vercel for $0, with preview links on every PR and a verified production.
> **PRD:** §15, §15.3, §16.2, §16.3.

---

## Task 13A: Server on Vercel

Branch `chore/13a-deploy-server` · PR `chore(deploy): server on Vercel`

- [ ] **13A.1** `owner`: Vercel CLI login or a scoped token.
- [ ] **13A.2** `repo`: Vercel project `vendora-server` from `server/`; MongoDB Atlas M0 and Vercel Blob; env vars set (`APP_URL` = the client's production URL).
- [ ] **13A.3** `server`: `STORAGE_DRIVER=vercel-blob`, QStash prod keys, MockGateway webhook URL; `/api/v1/health` green.

**Done when:** the production health URL returns `api: up, db: up`.

---

## Task 13B: Client on Vercel

Branch `chore/13b-deploy-client` · PR `chore(deploy): client on Vercel`

- [ ] **13B.1** `repo`: Vercel project `vendora-client` from `client/`, `API_URL` and `NEXT_PUBLIC_APP_URL` set; Vercel GitHub integration for both projects.
- [ ] **13B.2** `repo`: Previews use their own database; README shows the production URLs.

**Done when:** a PR gets preview links and production loads the home page.

---

## Task 13C: Verify and hand off

Branch `chore/13c-verify` · PR `chore(deploy): production verification`

- [ ] **13C.1** `repo`: Seed production, run the demo tour end to end (sign in, buy, ship, review, approve), emails arrive with production links.
- [ ] **13C.2** `docs`: Owner handoff notes (logins, how to reset the demo, where each credential lives).

**Done when:** the owner runs the demo tour on production without help.
