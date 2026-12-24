# Phase 11: Auto-process

> **Goal:** with the admin switch on, everything that waits on a person moves by itself after the interval: shipments, requests, products, suggestions, withdrawals, reviews, questions and answers. Only admins see the timers.
> **PRD:** §4.13, §4.15.1, §8.2.

---

## Task 11A: Engine and admin timers

Branch `feat/11a-auto-process-engine` · PR `Auto-process engine`

Boards: `Admin` (Auto-process strip), `AdminSettings`, `AdminProducts`, `AdminModeration`

- [ ] **11A.1** `owner`: QStash keys: done in 0H. Local stays on `JOB_DRIVER=local`; QStash calls the server in production (13A).
- [ ] **11A.2** `server`: `autoAt` + QStash scheduling on entering a waiting state, `POST /internal/jobs/advance` (re-checks, idempotent, same service functions with `by: "auto"`), rescheduling when the switch or interval changes.
- [ ] **11A.3** `client`: Live "Auto-approval in m:ss" pills in the admin queues and the strip's on/off state.
- [ ] **11A.4** `server` + `client`: The dashboard's "Waiting for you" cards say "Next in m:ss" while auto-process is on (10A shows "Oldest …"), and `queue.updated` on `private-admins` refreshes the nav counts live (10A refetches them on every admin page).
- [ ] **11A.5** `client`: The admin Shipments tab shows "Next step in m:ss" under an open shipment's status while auto-process is on (board `AdminOrders`; 10B shows the status alone).

**Done when:** turning the switch on and off reschedules or cancels waiting items correctly.

---

## Task 11B: Shipments

Branch `feat/11b-auto-shipments` · PR `Shipment simulation`

Boards: `SellerShipment`, `AccountOrder`

- [ ] **11B.1** `server`: `paid → checking → sending → delivered` by itself (generated tracking number when the seller set none), through the 9F service (`advanceShipment` with `{ by: "auto" }`), so notifications and the order email follow; tell the store's owner when auto-process delivers ("shipment delivered, earnings released", `seller` category, §4.19).
- [ ] **11B.2** `client`: Check every page that shows a shipment (buyer order list, order page and dashboard; seller shipments, dashboard and earnings; admin orders) with the switch on: each step appears through Pusher without a refresh.

**Done when:** a paid order reaches delivered with no clicks; buyer and seller pages update live with no timer shown.

---

## Task 11C: Approvals

Branch `feat/11c-auto-approvals` · PR `Auto approvals`

Boards: `AdminRequests`, `AdminProducts`, `AdminSuggestions`, `AdminFinance`, `AdminModeration`

- [ ] **11C.1** `server`: Auto-approve seller, admin and close-store requests (a close-store one waits while its store has open shipments), product submissions, edit suggestions, withdrawals, and reviews / questions / answers.
- [ ] **11C.2** `client`: Check every row of the §4.13 table the same way, on the page of the person waiting (Become a partner, My products, Earnings, Reviews & questions, the product page) and in the admin queue: the new state appears through Pusher without a refresh, also when that notification category is off.

**Done when:** every queue empties itself after the interval and authors get the same notifications as a manual approval; no page needs a refresh to show it.
