<!--
Title: a useful sentence that starts with a verb, built from the task's PR line (`Add the product list with filters`). It becomes the squash commit on main.
Label: exactly one of feature / refactor / bug. Assignee: the owner.
-->

## Task

Completes <!-- e.g. 4A.1–4A.6 --> (`docs/tasks/<NN-phase>/task.md`).

## Summary

<!-- What this task delivers end to end, in a few lines. -->

## Server, in plain words

<!-- What changed on the backend and why it was built this way, for a frontend developer. "None" if untouched. -->

## Client

<!-- Frontend changes. "None" if untouched. -->

## API contract changes (PRD §7)

<!-- Endpoints or shapes added or changed; additive to /api/v1 only. "None" otherwise. -->

## Screenshots

<!-- For UI changes: desktop (1440px) and phone (390px), English and Persian (RTL). -->

| Desktop | Phone |
| ------- | ----- |
|         |       |

## Preview links

<!-- The Vercel bot comments the preview links. Production: client https://vendora-store-app.vercel.app · server https://vendora-server.vercel.app/api/v1/health -->

## Env vars

- [ ] None added
- [ ] Added, documented in the app's `.env.example` and PRD §15: <!-- names -->

## Docs updated

- [ ] Task checkboxes and phase status (`docs/tasks/`)
- [ ] `docs/PRD.md` (behavior or API contract changed)
- [ ] `docs/GLOSSARY.md` / `docs/adr/`
- [ ] Demo seed (a collection's shape changed)

## Tested locally

- [ ] `bash scripts/check.sh <app>` is clean for each touched app
- [ ] The task's "Done when" checks out
