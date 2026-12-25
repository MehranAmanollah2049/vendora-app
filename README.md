# Vendora

A multi-language, multi-category marketplace (practice/portfolio project), built as two standalone apps that talk only through the HTTP API (`/api/v1`):

- [`server/`](./server): REST API (Express 5, MongoDB).
- [`client/`](./client): web app (Next.js, next-intl, Tailwind, shadcn/ui).

The root holds project management only: docs, git hooks, CI and Claude Code files. Each app has its own `package.json`, lockfile, configs and env, and installs and builds alone.

This is a simulation: payments go through a mock gateway (no real money) and shipping is advanced by the auto-process engine.

## Prerequisites

- **Node.js 26** (see `.node-version`).
- **pnpm 12.26.0**, the version in `packageManager`: `npm install -g pnpm@12.26.0`.
- **git** and the **GitHub CLI** (`gh`), logged in with `gh auth login`.
- **MongoDB 8.0** for local development (set up in task 0C).

## First-time setup

```sh
git clone https://github.com/MehranAmanollah2049/vendora-app.git
cd vendora-app
pnpm install            # root tooling, then each app in its own folder; sets up the git hooks
```

Then create each app's env file from its example (the real files are git-ignored):

- `server/.env` from `server/.env.example`
- `client/.env.local` from `client/.env.example`

Load the demo data:

```sh
pnpm db:seed:demo       # resets the local database to deterministic demo data
```

Demo logins (all on the sign-in page; the 6-digit Sign-in code is printed in the server terminal):

| Role   | Email                                                      | Password                                |
| ------ | ---------------------------------------------------------- | --------------------------------------- |
| Admin  | `SEED_ADMIN_EMAIL` (`mehranamanollah13@gmail.com` locally) | `SEED_ADMIN_PASSWORD` (`admin` locally) |
| Seller | `mehranamanollah3040@gmail.com` (TechHub)                  | `seller`                                |
| Seller | `seller2…seller6@example.com`                              | `Password123!`                          |
| Buyer  | `user@example.com`, `user2…user10@example.com`             | `Password123!`                          |

`user2@example.com` has two-factor sign-in on: after the password it asks for the authenticator-app code instead of the emailed one. Add the key `VENDORADEMOTWOFA` to any authenticator app (Google Authenticator, 1Password…). It also works on production, where `@example.com` mail never arrives.

## Root commands

| Command                                                                | What it does                                                         |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `pnpm dev`                                                             | MongoDB, then the server and the client together, with prefixed logs |
| `pnpm dev:server` / `pnpm dev:client`                                  | one app only                                                         |
| `pnpm build` / `build:server` / `build:client`                         | build                                                                |
| `pnpm typecheck` / `lint` / `format` / `format:check` / `test`         | run in every app; `:server` / `:client` variants                     |
| `pnpm format:root` / `format:check:root`                               | Prettier on root files (docs, configs)                               |
| `pnpm db:start` / `db:stop` / `db:status` / `db:seed` / `db:seed:demo` | local MongoDB and seed data                                          |
| `pnpm check [server\|client] [--no-build]`                             | every check for an app, printing only failures                       |
| `pnpm doc prd <section\|Dnn\|toc>` / `pnpm doc task <id>`              | print one slice of the PRD or one task                               |

## Production

- Client: https://vendora-store-app.vercel.app
- Server: https://vendora-server.vercel.app/api/v1/health

Every PR gets Vercel preview links from the Vercel bot; previews use their own database (`vendora_preview`).

**Logins on production.** The Sign-in code is emailed, so only accounts with a real mailbox can sign in with a password:

- Admin: `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` (Vercel env of `vendora-server`).
- Seller (TechHub): `mehranamanollah3040@gmail.com`. Change its seeded password (`seller`) in Profile after every seed.
- Buyers: the `@example.com` demo buyers get no email, so sign up a new buyer with a real address, Google, or Telegram (connect it in Profile first).

**Reset the demo on production** (wipes the database; about 15 minutes, most of it re-uploading the 910 product photos to Blob). Run it from a laptop: the admin's "Reset demo data" button runs inside one serverless request and runs out of time on production.

```bash
cd server
node_modules/.bin/tsx --env-file=.env.production.local seed/run.ts --confirm
```

`server/.env.production.local` (git-ignored) holds `MONGODB_URI` (Vercel → `vendora-server` → Storage → the Atlas database), `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `NODE_ENV=production`, `STORAGE_DRIVER=vercel-blob` and `BLOB_READ_WRITE_TOKEN`. Every other variable comes from `server/.env`.

**Where each credential lives.** Production: Vercel env vars of `vendora-server` (server keys, marked Sensitive) and `vendora-store-app` (`API_URL` and the `NEXT_PUBLIC_*` keys). Local: `server/.env` and `client/.env.local`. The dashboards behind them, and what each needs for production, are in PRD §15.3 and task 13C (Google OAuth client, Telegram's BotFather Login Widget, MockGateway, Upstash QStash, Pusher, Gmail app password, Gemini and Groq keys, MongoDB Atlas and Vercel Blob from the Storage page).

## Docs

- `docs/PRD.md`: requirements (single source of truth).
- `docs/tasks/`: the build plan, one folder per phase.
