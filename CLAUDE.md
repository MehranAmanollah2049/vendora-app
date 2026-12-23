# Vendora

A multi-language, multi-category marketplace (a practice/portfolio project) built as two standalone apps in one monorepo:

- `server/`: REST API (Express 5, MongoDB).
- `client/`: web app (Next.js, next-intl, Tailwind, shadcn/ui).

Before working inside an app, read that app's `CLAUDE.md`.

The owner is a frontend developer. The backend is yours to own at senior level: explain backend choices in plain words in PR descriptions.

The UI is **serious, clean and modern**, and on phones it must **feel like a native app** (bottom tab bar, full-screen flows, bottom sheets, sticky action bars): PRD §14, client `CLAUDE.md`.

This is a **simulation**: payments go through MockGateway (no real money), shipping and approvals are advanced by the auto-process engine (PRD §4.13). Never wire a real payment provider or a real carrier.

## Where things live

- `docs/PRD.md` is the single source of truth for requirements. Open the section for what you're touching:

  | Topic                                       | Section    |
  | ------------------------------------------- | ---------- |
  | Roles and permissions                       | §2         |
  | Data model                                  | §3         |
  | Catalog, variants, offers, duplicates       | §4.1–4.5   |
  | Cart, checkout, wallet, shipping, refunds   | §4.8–4.12  |
  | Auto-process (simulation engine)            | §4.13      |
  | Discounts, reviews, Q&A, search, filters    | §4.14–4.18 |
  | Notifications, i18n, storefront, requests   | §4.19–4.25 |
  | Auth                                        | §5         |
  | Security                                    | §6         |
  | API contract                                | §7         |
  | Realtime (Pusher), jobs (QStash), externals | §8         |
  | Server                                      | §9         |
  | Client                                      | §10–14     |
  | Env vars and owner-provided credentials     | §15        |
  | Deployment                                  | §16        |
  | Repo, CI and git workflow                   | §17        |
  | Decisions and risks                         | §19        |
  | Roadmap                                     | §20        |

- **Never read `docs/PRD.md` whole.** Print only what you need with `bash scripts/doc.sh prd 7.3` (one section), `prd D11` (one decision), `prd toc` (headings), `task 8C` (one task). Until `scripts/doc.sh` exists (Phase 0), run `grep -n '^##' docs/PRD.md` and read just that line range.
- The **approved UI** is the claude.ai design canvas (PRD §12.0: link, slug, which board files belong to which page). Before building any screen, open its boards and match them; the PRD wins on behavior, the canvas on looks.
- `docs/tasks/` holds the plan: one folder per phase (`<NN-phase>/task.md`); a phase is one area (Home, Product list, User panel…) and each **task** is one page, desktop and phone, server and client together, with checkboxes. Index and status: `docs/tasks/README.md`.
- `docs/GLOSSARY.md` holds the domain vocabulary (Product, Variant, Offer, Store, Shipment, Ledger, Auto-process…), and `docs/adr/` the decision records. Use the glossary's terms in code, commits and PRs.
- `~/inventory-app` is the reference project (same owner). Auth, repo tooling, hooks, CI and the deploy pattern are **ported from it** (PRD D20). When the PRD says "as inventory-app §X", read that section there and copy its code rather than reinventing it.

## Working on tasks

- The owner starts work with "start phase X task Y". Work only on the task the owner names; when it's done, report back and wait.
- **One task = one branch = one PR**, holding the server and client work together as a vertical slice. "Done" means PRD §20 definition of done plus the task's own "Done when".
- In the same PR:
  - tick the task's checkboxes and update the phase status in `docs/tasks/README.md`;
  - update `docs/PRD.md` if behavior or the API contract changed;
  - update the demo seed if a collection's shape changed.
- Work discovered along the way goes into the phase's `task.md` as a new checkbox or task. No GitHub issues.
- When a task needs a credential or an account (PRD §15.3: Gmail, Google, Telegram, Pusher, QStash, MockGateway, Gemini, Vercel), stop and ask the owner, with exact steps for where to click and which values to put in which env file.

## The two apps

- The apps share no files: each has its own `package.json`, lockfile, configs and env, and each must install and build alone (`pnpm install --frozen-lockfile` inside the app folder, never with `--ignore-workspace`).
- They connect **only through the HTTP API** (`/api/v1`, PRD §1.2, §7). The client writes its own types from PRD §7; imports always stay inside the app's own folder.
- API changes: update PRD §7 first, and keep `/api/v1` changes additive.
- The root holds project management only: docs, git hooks, CI, Claude files and root scripts.

## Git and PRs

Every task follows this workflow; work never happens on `main`:

1. `git switch main && git pull`. If the previous task's PR is still open, ask the owner before starting.
2. `git switch -c <type>/<task-id>-<name>`, e.g. `feat/4a-product-list`.
3. Commit on the branch, one app or area per commit. Messages are plain sentences starting with a capital letter, no `type(scope):` prefix and no final period (`Add the server health route`); commitlint enforces this.
4. Tick the task's boxes and update the docs.
5. Run, **once** when the work is done, `bash scripts/check.sh <app>` for each touched app (typecheck, lint, format check, tests, build; prints only failures). Then check the task's "Done when".
   While working, run only the tests that depend on what you changed, `pnpm --dir <app> exec vitest related --run <changed files>...` (it follows imports, so it also finds tests in other files), not the whole suite; a full server run takes about 2 minutes. A red check is a real failure: fix it, don't rerun hoping it turns green.
6. `git push -u origin <branch>`.
7. `gh pr create --title "<title>" --label <feature|refactor|bug> --assignee MehranAmanollah2049`, the template filled in. The title is a useful sentence that **starts with a verb** (Add, Implement, Build, Fix, Refactor…) and says what the PR delivers: the task's PR line turned into an action (`Tokens, fonts, icons and base components` → `Add design tokens, fonts, icons and base UI components`); commit style otherwise (capital first letter, no final period, no `type(scope):`). Every PR gets exactly one of those labels and is assigned to the owner.
8. `gh pr checks --watch`. CI runs three checks for both apps: **typecheck**, **format**, **test** (PRD §17.1). Fix any red check with a new commit.
9. Send the owner the PR link (and the Vercel preview link once deploy exists). The owner approves every merge; then `gh pr merge <n> --squash --delete-branch`, `git switch main && git pull`.

To update a branch, merge `main` into it (`git fetch && git merge origin/main`). Never rebase pushed work; force pushes are blocked.

## Local environment

- `pnpm dev` at the root starts MongoDB (replica set), the server and the client. All commands are in the root `package.json`.
- `pnpm db:seed:demo` resets the local database to deterministic demo data (logins listed in README).
- Password sign-in needs a 6-digit Sign-in code; with `MAIL_DRIVER=console` it's printed in the server terminal.
- Secrets live in `server/.env` and `client/.env.local`, which are git-ignored and never committed. You may read and edit them (owner decision 2026-12-22); never print secret values in output, commits or PRs. Each `.env.example` documents every variable. To add a variable, add it there and to PRD §15; credentials the owner must create (PRD §15.3) still need the owner.

## Skills

- **Ponytail** is active on every task: the smallest change that fully solves the task; no features, options or abstractions the PRD doesn't ask for. Mark known limits with `shortcut: <limit>, <when to upgrade>`.
- **Graphify**: see below. `graphify-out/` is git-ignored (root and both apps).
- Matt Pocock skills: planned work lives in `docs/tasks/` (see `docs/agents/issue-tracker.md`); domain docs are `docs/GLOSSARY.md` + `docs/adr/` (see `docs/agents/domain.md`).

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:

- When graphify-out/graph.json exists, use the graph before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. For a precise structural lookup, run a terse `file:line` command — `graphify def NAME`, `graphify callers NAME` / `graphify callees NAME` (add `--depth 3` for callers of callers), `graphify chain FROM TO`, `graphify importers FILE`, `graphify tests NAME`, or `graphify outline FILE`; `callers` already cross-checks with rg, so do not grep again to confirm. Use `graphify query "<question>"` for a broad question about how a feature spans files. Read raw files only for the lines these commands point to. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, `graphify section "<heading>"` prints that section's text, so the .md need not be opened. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.
