# Tasks

The build plan for Vendora. The PRD (`docs/PRD.md`) stays the source of truth for behavior; these files only say **what to build, in which order**. Looks come from the design canvas (PRD §12.0): the result of every task is the approved design, on desktop and phone.

## How it's organized

| Level    | Example                 | Meaning                                                                                                                                     |
| -------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Phase    | `08-user-panel/task.md` | One area of the app: a page group such as Home, Product list, User panel, Admin panel.                                                      |
| Task     | `8C` Orders             | **One page** (or one clear feature), desktop and phone together, **server and client together**. One branch, one PR.                        |
| Checkbox | `8C.2`                  | A piece of that task, tagged `server`, `client`, `seed`, `repo`, `docs` or `owner` (the owner does it; Claude stops and gives exact steps). |

Every task lists:

- `Boards:` the canvas boards to open first (`Mobile…` = phone, `…Empty` = empty state). Build to match them.
- `PRD:` the sections that hold the rules.
- **Done when:** what must work at the end, checked at 1440px and 390px, in English and Persian (RTL).

## Rules

1. The owner starts work with "start phase X task Y". Work only on that task; report back and wait.
2. Follow the git workflow in the root `CLAUDE.md` (branch from `main`, `scripts/check.sh`, PR, CI green, owner merges).
3. In the same PR: tick the task's boxes, update the status below, update `docs/PRD.md` if behavior or the API changed (§7 first), and the demo seed if a collection changed.
4. Each task ships its loading skeleton, empty state, error state, all 4 locales, motion (PRD §14.1) and animated numbers. From 2B on, every page showing something auto-process can move (PRD §4.13) also updates live through Pusher (§8.1): nobody refreshes to see a new status.
5. A task that grows too big is split into `8C-1`, `8C-2` (each its own PR). Work found along the way goes into the phase's `task.md` as a new checkbox or task.
6. A task is done when its **Done when** holds and the PRD §20 definition of done is met.

## Phases (in order)

| #   | Phase                                                | Tasks   | Status                    |
| --- | ---------------------------------------------------- | ------- | ------------------------- |
| 00  | [Foundation](00-foundation/task.md)                  | 0A–0H   | Done                      |
| 01  | [Auth pages](01-auth/task.md)                        | 1A–1E   | In progress (1E)          |
| 02  | [Storefront shell](02-storefront-shell/task.md)      | 2A–2F   | Done                      |
| 03  | [Home](03-home/task.md)                              | 3A–3B   | Done                      |
| 04  | [Product lists and search](04-product-lists/task.md) | 4A–4E   | Done                      |
| 05  | [Single product](05-single-product/task.md)          | 5A–5H   | Done                      |
| 06  | [Stores](06-stores/task.md)                          | 6A–6B   | Done                      |
| 07  | [Cart and checkout](07-cart-checkout/task.md)        | 7A–7E   | In progress (7D.1, owner) |
| 08  | [User panel](08-user-panel/task.md)                  | 8A–8L   | In progress (8A–8L done)  |
| 09  | [Seller panel](09-seller-panel/task.md)              | 9A–9J   | Done                      |
| 10  | [Admin panel](10-admin-panel/task.md)                | 10A–10P | Done                      |
| 11  | [Auto-process](11-auto-process/task.md)              | 11A–11C | Done (one PR)             |
| 12  | [Demo data and polish](12-demo-polish/task.md)       | 12A     | Done                      |
| 13  | [Deploy](13-deploy/task.md)                          | 13A–13D | In progress (13C.2, 13D)  |
| 14  | [Stories](14-stories/task.md)                        | 14A–14D | Not started               |

Status values: `Not started` · `In progress (task X)` · `Done`.

**Why this order:** the demo database (0F–0G) fills the catalog first, so the storefront (02–06) can be built on real-looking data before the panels that create it. The buyer's path comes next (07 checkout creates orders, 08 shows them), then the seller (09 works on those orders and offers), then the admin (10 approves what users and sellers send). Auto-process (11) automates the admin and seller steps once they all exist by hand.
