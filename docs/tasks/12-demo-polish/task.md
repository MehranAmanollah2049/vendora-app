# Phase 12: Demo data and polish

> **Goal:** the demo feels alive from the first visit, every language reads naturally, and every page passes the design, motion and accessibility checks.
> **PRD:** §18.3, §4.20, §14.1, §14.4, §18.2.

---

## Task 12A: Full demo activity

Branch `feat/12a-demo-activity` · PR `feat(seed): full demo activity`

- [ ] **12A.1** `seed`: Through the real services: orders in every status, ledger, wallets, reviews and Q&A in every approval state, lists, visits, notifications, codes, requests, withdrawals.
- [ ] **12A.2** `docs`: README demo logins and a 5-minute demo tour.

**Done when:** every page of every panel has data after `pnpm db:seed:demo`; two runs are identical.

---

## Task 12B: Translations pass

Branch `feat/12b-translations` · PR `feat(i18n): translations pass`

- [ ] **12B.1** `client`: Review all 4 message files: Persian in the friendly tone (§4.20), Arabic and Kurdish natural; emails and toasts too.
- [ ] **12B.2** `client`: RTL check of every page (mirrors, directional icons, numbers, dates).

**Done when:** `pnpm i18n:check` passes and a native-reader pass finds no stiff or literal Persian.

---

## Task 12C: Design, motion and accessibility pass

Branch `feat/12c-polish` · PR `feat(client): design, motion and a11y pass`

- [ ] **12C.1** `client`: Every page against its boards at 1440 and 390, at 3× zoom for alignment and lines.
- [ ] **12C.2** `client`: Motion: nothing jumps, every number animates, overlays animate out; reduced motion respected.
- [ ] **12C.3** `client`: Keyboard and screen reader pass, Playwright smoke tests (§18.2), Lighthouse on home, list and product.

**Done when:** the checklist is clean and the smoke tests pass.
