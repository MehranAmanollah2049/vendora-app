# Phase 06: Stores

> **Goal:** the stores list and each store's page, with store likes and store reviews.
> **PRD:** §3.5, §3.23, §4.15, §12.10.

---

## Task 6A: Stores list

Branch `feat/6a-stores-list` · PR `Stores list`

Boards: `Stores`, `MobileStores`, `MobileStoresFilters`

- [x] **6A.1** `server`: `GET /stores` (search, filters, sort, ratings, counts).
- [x] **6A.2** `client`: `/stores` with filters (sidebar / phone sheet), store cards (initials tile when no logo), infinite scroll.

**Done when:** the list matches its boards with seeded stores.

---

## Task 6B: Store page

Branch `feat/6b-store-page` · PR `Store page, likes and reviews`

Boards: `Store`, `MobileStore`, `StoreReview`, `StoreReviewNone`, `MobileStoreReview`, `MobileStoreReviewNone`

- [x] **6B.1** `server`: `GET /stores/:slug`, its products, `StoreLike` (then turn on the like button of the store card, 3B), `GET /stores/:slug/reviews` and `/reviewable` (§7.3).
- [x] **6B.2** `client`: `/stores/[slug]`: header, like button (social only), products list, about + returns, reviews list and the store review dialog (or "nothing to review").
- [x] **6B.3** `server` `client`: "Translated · Show original" on store reviews (`original` in `GET /stores/:slug/reviews`), and on the author's own pending reviews, questions and answers on the product page (owner, 2026-12-22, PRD §4.15.3).

**Done when:** a store page matches the boards; likes never touch the user's lists.
