# Phase 00: Foundation

> **Goal:** both apps install, build and run with `pnpm dev`; tooling, hooks and CI match inventory-app; the design system every page uses is ready; the local database starts full of demo catalog data.
> **PRD:** §1.2, §3, §9, §10, §11, §13.3, §14.1–14.3, §14.9, §15, §16.1, §17, §18.3.
> Port everything marked "as inventory-app" from `~/inventory-app` instead of reinventing it (PRD D20).

---

## Task 0A: Repository and root tooling

Branch `chore/0a-repo-root` · PR `Repository and root tooling`

- [x] **0A.1** `owner`: Create the public GitHub repo `vendora-app` (owner decision 2026-12-15: public, created by Claude with `gh`).
- [x] **0A.2** `repo`: `git init`, `.gitignore` (env files, `graphify-out/` at root and in both apps), first commit of the docs on `main`, push.
- [x] **0A.3** `repo`: Root pnpm workspace for management only, Prettier for root files, Husky + lint-staged + commitlint (plain sentence-case messages, owner decision 2026-12-15), as inventory-app.
- [x] **0A.4** `repo`: `scripts/doc.sh` (`prd <section|Dnn|toc>`, `task <id>`) and `scripts/check.sh <app>` (typecheck, lint, format check, tests, build; prints only failures), ported.
- [x] **0A.5** `repo`: Root `package.json` scripts (`dev`, `db:seed:demo`), README skeleton.

**Done when:** `bash scripts/doc.sh task 8C` prints that task; a commit with a bad message is rejected.

---

## Task 0B: CI, PR template and Claude setup

Branch `chore/0b-ci-claude` · PR `CI, PR template and Claude setup`

- [x] **0B.1** `repo`: `.github/workflows/ci.yml` per PRD §17.1 (typecheck, format, test per app with path filter, `ci-ok`), as inventory-app.
- [x] **0B.2** `repo`: PR template (summary, task id, backend notes in plain words, screenshots desktop + phone, preview links).
- [x] **0B.3** `repo`: `.claude/` settings and hooks ported (guardrails, env-file block, format-on-edit, typecheck-on-stop).
- [x] **0B.4** `docs`: `docs/agents/issue-tracker.md`, `docs/agents/domain.md`, `docs/GLOSSARY.md`, `docs/adr/0001-record-decisions.md`.
- [ ] **0B.5** `owner`: Branch protection on `main` (required check `ci-ok`, no force push).

**Done when:** a test PR shows the checks and `ci-ok`; pushing to `main` directly is refused.

---

## Task 0C: Server scaffold

Branch `feat/0c-server-scaffold` · PR `Server scaffold, health and local MongoDB`

- [x] **0C.1** `server`: Express 5 + TypeScript strict ESM in `server/` with inventory-app's layout (config via Zod env, pino, error handler with §7.2 codes, `/api/v1`).
- [x] **0C.2** `server`: Local MongoDB replica set, Mongoose, `GET /api/v1/health`.
- [x] **0C.3** `server`: Driver skeleton (`MAIL`, `STORAGE`, `JOB`, `REALTIME`, `PAYMENT`, `TRANSLATE`) with the local/console/fake versions; `afterCommit()` (§9.2).
- [x] **0C.4** `server`: Vitest + Supertest + mongodb-memory-server; scripts `typecheck lint format format:check build test`.
- [x] **0C.5** `server`: `.env.example` with every §15.1 variable.
- [x] **0C.6** `server`: Security baseline of §6 (headers, CORS to the client origin (no CORS headers: same-origin through the rewrite, §1.2; writes need the client `Origin`), body limits, rate-limit helper, input validation with Zod), as inventory-app.

**Done when:** `pnpm dev` starts Mongo + server; `/api/v1/health` → `{ api: "up", db: "up" }`; `scripts/check.sh server` is clean.

---

## Task 0D: Client scaffold and i18n

Branch `feat/0d-client-scaffold` · PR `Client scaffold with next-intl and RTL`

- [x] **0D.1** `client`: Next.js App Router in `client/` (alias `~/*`), Tailwind 4, the §11 folders and layer rule.
- [x] **0D.2** `client`: next-intl with en / fa / ar / ckb, `<html lang dir>`, `proxy.ts`, messages files, `pnpm i18n:check` in `test`.
- [x] **0D.3** `client`: `lib/api-client.ts` (as inventory-app: CSRF, refresh, typed errors, `Accept-Language`), TanStack Query provider, `/api` rewrite.
- [x] **0D.4** `client`: `lib` money / number / date helpers (locale digits, Solar Hijri in fa, any-digit input) with tests; `NEXT_PUBLIC_APP_URL` helper for links (never a hard-coded domain).

**Done when:** `/` and `/fa` show "API: up · DB: up", `/fa` is RTL; `scripts/check.sh client` is clean.

---

## Task 0E: Design system

Branch `feat/0e-design-system` · PR `Tokens, fonts, icons and base components`

Boards: `Brand`, `ProductCard`, `Toasts`, `MobileToasts`, `MobileToastsBar`, `MobileToastsUndo`

- [x] **0E.1** `client`: Tokens (§14.2) as CSS variables + Tailwind theme, light only; fonts Geist, Bricolage Grotesque, Plus Jakarta Sans (prices), Yekan Bakh (RTL).
- [x] **0E.2** `client`: Hugeicons + one `Icon` wrapper (stroke 1.75, RTL flip); logo and app icons from `Brand`; PWA manifest.
- [x] **0E.3** `client`: shadcn init, restyled: `Button` variants (§14.6), `Tooltip`, `Skeleton`, outlined dot `StatusBadge`, `EmptyState`, `ResponsiveDialog` (dialog ↔ drawer, §14.7), `Select` / `Popover` + `Command`.
- [x] **0E.4** `client`: `Toaster` = shadcn `sonner` restyled exactly as §14.9 (unstyled + classNames, Hugeicons `icons`, `--toast-offset`, Undo line); `AnimatedNumber` (count up on view, roll on change, reduced motion, §14.1).
- [x] **0E.5** `client`: A dev-only `/dev/ui` page with every base component and every toast scenario, in en and fa.

- [x] **0E.6** `client`: Selects with more than ~6 options open a `Drawer` on phones (§14.6).
- [ ] **0E.7** `client`: Yekan Bakh Regular and Bold and Rokh Bold as `.woff2` (§11); the app ships the owner's `.ttf`/`.otf` files for now (RTL uses no other weight).
- [x] **0E.8** `client`: A tap on a disabled option shows its tooltip for ~2s on touch (§14.6); Base UI tooltips don't open on touch.

**Done when:** `/dev/ui` matches the canvas look (toasts checked against the `Toasts` boards at 3× zoom), in LTR and RTL.

---

## Task 0F: Demo database, people and catalog tree

Branch `feat/0f-demo-db-catalog` · PR `Demo database with users, stores and catalog tree`

- [x] **0F.1** `server`: `server/seed/` (one data file per collection, fixed ids, fixed PRNG seed), a runner that resets the database; `pnpm db:seed:demo` (refuses production without a confirm flag).
- [x] **0F.2** `seed`: Users (admin from `SEED_ADMIN_*`, `seller@example.com` + 5 sellers, `user@example.com` + ~10 buyers, password `Password123!`); stores (Vendora + 6, `returnDays` mixed).
- [x] **0F.3** `seed`: Catalog tree per §18.3 (~8 top / ~30 leaf categories with the §4.17 attributes, 4 locales), ~40 brands, Settings defaults.
- [x] **0F.4** `server`: Self-check: two runs give identical data; inherited attribute keys are unique.
- [x] **0F.5** `docs`: README demo logins.

**Done when:** `pnpm db:seed:demo` fills users, stores, categories, attributes, brands and settings.

- [x] **0F.6** `seed`: Category `image` (transparent tile images) once §19.3 q3 is answered (with 0G.1).

---

## Task 0G: Demo database, products, offers and images

Branch `feat/0g-demo-db-products` · PR `Demo products, offers and images`

- [x] **0G.1** `owner`: Answer §19.3 q3 (where the transparent demo product images come from).
- [x] **0G.2** `seed`: Images under `server/seed/images/` with `LICENSES.md`, copied to local storage by the runner.
- [x] **0G.3** `seed`: Generator for ~300 products across every leaf (titles, specs that pass the attributes, variants, `searchText`, top ~50 translated).
- [x] **0G.4** `seed`: Offers from Vendora and the 6 stores (prices, sales some ending soon, stock incl. low / out, warranty), 180 days of price history, cached stats (§4.5), home banners, approved reviews and Q&A for the top products.
- [x] **0G.5** `server`: Self-check: specs and variants follow their category; totals match §18.3.

- [x] **0G.6** `seed`: Download the brands' own product shots (313 products, each leaf covered), make them transparent 1000×1000 WebP (two images per product: the cover and a second view or close-up) and list every source in `LICENSES.md`. The catalog was rebuilt around the products whose photos could be fetched.
- [ ] **0G.7** `owner`: Images for brands whose sites refuse automated requests (Sony, Adidas, Levi's, LEGO, Canon, JBL, New Balance, KitchenAid, Under Armour, Columbia, Uniqlo, Asics, Vans, The North Face, Garmin, Ralph Lauren, Dyson, Logitech, CeraVe…). They were taken out of the seed, which now has 22 brands, all with products; each comes back with its photos.

**Done when:** the database holds ~300 products with variants, offers, price history, images, banners and some reviews; two runs give the same data.

Orders, ledger, lists and notifications are created through the real services in the task that builds each feature (each extends the seed) and completed in 12A.
