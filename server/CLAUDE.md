# Server: Express API

Express 5, TypeScript (strict, ESM), Mongoose, MongoDB running as a replica set. The server owns all data and business rules. The API contract it serves is `docs/PRD.md` §7. It deploys to Vercel as a serverless Express app (PRD §16.2): no long-running processes, no in-memory state between requests.

## Layers

Requests flow `route → middleware → controller → service → model` (PRD §9.2). Each module lives in `src/modules/<name>/` with `*.routes.ts`, `*.controller.ts`, `*.service.ts`, `*.model.ts`, `*.schemas.ts` and `*.types.ts`.

| Layer       | Contains                                                                                                                                        |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Routes      | Path, middleware and Zod schemas                                                                                                                |
| Controllers | HTTP ↔ service translation only                                                                                                                 |
| Services    | Business rules, role and store scoping, transactions, audit events, side effects after commit. Plain functions of their inputs (no `req`/`res`) |
| Models      | Schema and indexes                                                                                                                              |

## Invariants

- **Money is integer cents (USD)** in the database, the services and the API.
- **Balances change only through the ledger** (`wallet` module): one transaction that appends `LedgerEntry` rows and updates the cached `Account` balance with a conditional update; balances never go negative (PRD §3.12). Never `$set` a balance.
- **Stock changes only through the offers stock helpers**: conditional `$inc` on `stock`/`reserved` inside the checkout/payment/cancel transactions (PRD §4.9, §4.12).
- **One service function per transition.** Admin actions and auto-process jobs call the same function (`by: "auto" | adminId`). Job handlers re-check the setting and the expected status and no-op otherwise; they are idempotent (PRD §4.13).
- **Side effects after commit**: Pusher events, notifications and QStash scheduling go through `afterCommit()`; never publish inside a transaction. Pusher payloads are small ids/statuses; the client refetches.
- **Scoping**: seller endpoints are scoped by `req.auth.user.storeId`; out-of-scope reads return `404`. Buyers never receive commission data (PRD §2.3).
- **Roles** are read from the database on every request. Last-admin and self-demotion rules in PRD §2.1.
- **Localized text** (`L10n`) is stored as `{ en, fa?, ar?, ckb? }`. Public endpoints resolve it to the `Accept-Language` locale with `en` fallback; seller/admin edit endpoints return the full object (PRD §7.1).
- **Category attributes drive validation**: product specs and variant attrs are validated against the category's inherited `AttributeDef`s (PRD §4.1.1).
- **Inputs:** every input is parsed by a strict Zod schema (unknown keys → `422`). Services copy allowed fields explicitly.
- **Errors:** services throw typed `AppError`s; the error handler renders `{ error: { code, message, details, requestId } }`.
- **External services sit behind drivers** (`MAIL_DRIVER`, `STORAGE_DRIVER`, `PAYMENT_DRIVER`, `JOB_DRIVER`, `REALTIME_DRIVER`, AI via Gemini, Groq as fallback; PRD §8.3). Tests use the fake/noop/local drivers and never hit the network.
- **Machine endpoints** (MockGateway webhook, QStash callbacks) verify signatures, are idempotent, and re-read the source of truth before applying (PRD §6).
- **Env:** config comes only from `src/config/env.ts`. A new variable also goes into `.env.example` and PRD §15.1; set its local value in `server/.env` (or ask the owner when it's an owner-provided credential).
- **Security:** the checklist is PRD §6. Re-read it when touching auth, money, uploads, webhooks, queries built from user input, or logging.

## API changes

Change PRD §7 first, in the same PR. Within `/api/v1`, add endpoints and optional fields only.

## Auth

Ported from `~/inventory-app/server/src/modules/auth` (PRD §5). Copy it and apply only the listed differences (no invites, no suppliers, `iss`/`aud` names, store loading).

## Data

- The local database is a single-node replica set started by `pnpm db:start`, so transactions work locally.
- `pnpm db:seed:demo` rebuilds deterministic demo data for every collection (PRD §18.3). When a collection's shape changes, update the seed in the same PR and keep its ledger check passing (every account balance equals the sum of its entries).

## Tests

Vitest + Supertest against an in-memory replica set. For each endpoint cover: every role (guest, user, seller, admin), store scoping, validation errors, conflict rules. For money, stock and state machines also cover concurrency, idempotent retries, and auto-process vs. admin races (PRD §18.1).

To run only the tests you touched: `pnpm --dir server exec vitest run tests/integration/<file>`.

## Recipes

Filled in once the first full module exists (copy-the-reference pointers, as in inventory-app's server `CLAUDE.md`).
