# Domain Docs

How the engineering skills should consume this repo's domain documentation.

This repo has a **single context**, and its domain docs live under `docs/`, not at the repo root.

## Before exploring, read these

- **`docs/GLOSSARY.md`**: the domain vocabulary. Wherever a skill says root `GLOSSARY.md`, use this file.
- **`docs/adr/`**: read the ADRs that touch the area you're about to work in.
- **`docs/PRD.md`**: the requirements, the single source of truth for behavior and the API contract. Never read it whole: `bash scripts/doc.sh prd <section>`.

## File structure

```
/
├── docs/
│   ├── GLOSSARY.md
│   ├── PRD.md
│   ├── adr/
│   │   ├── 0001-record-decisions.md
│   │   └── …
│   ├── agents/
│   └── tasks/
├── client/
└── server/
```

There is no `GLOSSARY-MAP.md`. Don't create a root `GLOSSARY.md` or `docs/adr/` under an app.

## Use the glossary's vocabulary

When your output names a domain concept (a task title, a commit, a PR, a test name, a hypothesis), use the term as `docs/GLOSSARY.md` defines it. Don't drift to synonyms it lists under _Avoid_.

If the concept you need isn't in the glossary yet, either you're inventing language the project doesn't use (reconsider) or there's a real gap (add it with `/domain-modeling`).

## Flag ADR conflicts

If your output contradicts an existing ADR, say so explicitly rather than silently overriding it:

> _Contradicts ADR-0001, but worth reopening because…_
