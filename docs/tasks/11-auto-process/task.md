# Phase 11: Auto-process

> **Goal:** with the admin switch on, everything that waits on a person moves by itself after the interval: shipments, requests, products, suggestions, withdrawals, reviews, questions and answers. Only admins see the timers.
> **PRD:** §4.13, §4.15.1, §8.2.

---

## Task 11A: Engine and admin timers

Branch `feat/11a-auto-process-engine` · PR `feat(auto): auto-process engine`

Boards: `Admin` (Auto-process strip), `AdminSettings`, `AdminProducts`, `AdminModeration`

- [ ] **11A.1** `owner`: QStash keys (exact steps, §15.3).
- [ ] **11A.2** `server`: `autoAt` + QStash scheduling on entering a waiting state, `POST /internal/jobs/advance` (re-checks, idempotent, same service functions with `by: "auto"`), rescheduling when the switch or interval changes.
- [ ] **11A.3** `client`: Live "Auto-approval in m:ss" pills in the admin queues and the strip's on/off state.

**Done when:** turning the switch on and off reschedules or cancels waiting items correctly.

---

## Task 11B: Shipments

Branch `feat/11b-auto-shipments` · PR `feat(auto): shipment simulation`

Boards: `SellerShipment`, `AccountOrder`

- [ ] **11B.1** `server`: `paid → checking → sending → delivered` by itself (generated tracking number when the seller set none), through the 9F service, so notifications and the order email follow.

**Done when:** a paid order reaches delivered with no clicks; buyer and seller pages update live with no timer shown.

---

## Task 11C: Approvals

Branch `feat/11c-auto-approvals` · PR `feat(auto): auto approvals`

Boards: `AdminRequests`, `AdminProducts`, `AdminSuggestions`, `AdminFinance`, `AdminModeration`

- [ ] **11C.1** `server`: Auto-approve seller and admin requests, product submissions, edit suggestions, withdrawals, and reviews / questions / answers.

**Done when:** every queue empties itself after the interval and authors get the same notifications as a manual approval.
