# Issue tracker: `docs/tasks/`

This repo uses **no GitHub Issues**. Planned work lives in markdown under `docs/tasks/`, and pull requests complete it.

## Layout

- `docs/tasks/README.md`: the index of phases and each phase's status.
- `docs/tasks/<NN-phase-name>/task.md`: one file per **Phase** (one area of the app), split into **Tasks** (`## Task 4A: Product list`), each split into **Checkboxes** (`- [ ] **4A.3** \`server\`: …`).
- One task is one page (or one clear feature), desktop and phone, server and client together. It names its branch and PR title, the canvas boards and PRD sections, and ends with a **Done when** check. One task = one branch = one PR.
- Checkbox tags: `server`, `client`, `seed`, `repo`, `docs` or `owner` (something only the owner can do: stop and give them exact steps).

## When a skill says "publish to the issue tracker"

- **A spec (`to-spec`):** add a new task to the right `task.md` (a new phase only when the owner asks). Write the spec as the task's checkboxes plus a **Done when**, and put requirements that change behavior or the API contract into `docs/PRD.md` first (§7 for the API).
- **Tickets (`to-tickets`):** add them as checkboxes under the task they belong to, numbered after the last one (`4A.7`, `4A.8`, …). Mark work found along the way with _(found during 4A)_.
- Never run `gh issue create`.

## When a skill says "fetch the relevant ticket"

The owner names a task or checkbox ID (`4A`, `4A.3`). Print it with `bash scripts/doc.sh task 4A`, then read the PRD sections it lists with `bash scripts/doc.sh prd <n>`.

## Closing work

The PR that completes a checkbox ticks it in the same PR, and updates the phase status in `docs/tasks/README.md` (`Not started` · `In progress (task X)` · `Done`).

## Not used here

- **Triage labels:** none. `/triage` doesn't apply: there is no incoming issue queue. Stop and tell the owner if a skill needs one.
- **Wayfinding (`/wayfinder`):** not set up. Stop and tell the owner instead of inventing a map file.
