# Hard-to-reverse decisions are recorded as ADRs here; inventory-app's carry over

A decision gets an ADR in `docs/adr/` when it is expensive to reverse, a newcomer would question it, and there was a real alternative. Each ADR is short: the decision as its title, why, the options considered, the consequences. Smaller decisions stay in the PRD's decisions table (§19.1), which remains the full log. An ADR is never edited to change its decision: a new ADR supersedes it and says so.

Vendora ports its auth, tooling and deploy pattern from inventory-app (PRD D20), so the decisions behind those parts are inventory-app's ADRs, not copies here: API-only connection through the Next.js proxy (its ADR-0001), management-only monorepo with standalone apps (ADR-0002), stock as an immutable ledger (ADR-0003, the pattern behind Vendora's **Ledger**), cookie auth with refresh rotation (ADR-0004), OAuth redirects through the rewrite (ADR-0005).

## Considered Options

- **Copy inventory-app's ADRs into this repo:** rejected because two copies would drift; the PRD already names each one where it applies.
- **Only the PRD decisions table:** rejected because a one-line row can't hold the alternatives and consequences an agent needs before changing course.

## Consequences

- When a Vendora task departs from a ported inventory-app decision, it adds a Vendora ADR that supersedes it for this repo.
- Agents read `docs/adr/` before working in an area (`docs/agents/domain.md`).
