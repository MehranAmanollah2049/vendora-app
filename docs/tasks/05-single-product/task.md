# Phase 05: Single product

> **Goal:** the product page, desktop and phone, with buying, reviews, questions (with approval), lists and compare.
> **PRD:** §4.1–4.7, §4.15, §4.15.1, §4.16, §12.4, §12.12, §14.7.

---

## Task 5A: Product page, top and buy box

Branch `feat/5a-product-top` · PR `Gallery, variants and buy box`

Boards: `Product`, `MobileProduct`

- [x] **5A.1** `server`: `GET /products/:idOrSlug` (localized, variants, offers per variant with the best offer first, stats, breadcrumbs; a merged product answers `308` to its new slug).
- [x] **5A.2** `server`: The cached product stats service (§4.5: `minPrice`, `maxDiscountPct`, `inStock`, `sellerCount`, rating, sales), called in the same transaction by every later change (offers 9B/9D, paid orders 7D, approved reviews 10E).
- [x] **5A.3** `client`: Records the visit when signed in (`POST /visits`, 3B), then refreshes "Recently viewed". `/p/[id]/[slug]`: gallery, title + rating row, variant pickers (no layout shift), buy box with seller radio rows, "+N sellers", Add to cart placeholder (wired in 7A), phone sticky bar and section order.
- [x] `client`: the loading skeleton keeps the page's 56px space above the footer, so the buy box no longer runs into it (owner, 2026-12-30).

**Done when:** picking a variant or seller updates price, stock and URL; matches both boards.

---

## Task 5B: Details, specs, price history, similar

Branch `feat/5b-product-details` · PR `Specs, description, price history and similar`

Boards: `Product`, `MobileProduct`

> From 5A: the action rail still needs its price history button, and "Key features" its "All specifications ⌄" link. `specGroups` already comes with `GET /products/:idOrSlug`. `viewCount` (§4.5) isn't counted anywhere yet; that response is publicly cached, so it needs its own request.

- [x] **5B.1** `server`: Price history (`PricePoint`, ranges), similar products.
- [x] **5B.2** `client`: Sticky section tabs, Description, grouped Specifications, the price history chart (hover, ranges, animated numbers), Similar products row.

- [x] **5B.3** `client`: Sliders, snap rows and photos can't be selected or dragged off, on every page (owner, 2026-12-20).

**Done when:** the lower page matches both boards; the chart works with touch on phones.

---

## Task 5C: Reviews

Branch `feat/5c-reviews` · PR `Reviews with approval`

Boards: `Product` (reviews), `ProductReview`, `ProductReviewEdit`, `ProductReviewDelete`, `ProductPosted`, `ProductReviewInReview` + their `Mobile…`

> From 6B: the Review model, `PUT /products/:id/reviews/me` (create only, stays `pending`) and the form's fields (`client/modules/reviews`) already exist. Left here: editing and deleting a review, votes, the list and summary, recalculating product and store ratings.

> From 5B: add the "Reviews" tab to `TABS` in `client/widgets/product-page/section-tabs.tsx`.

> From 5A: the rating row still needs the "N reviews ›" and "Review summary" pills. Approving a review calls `refreshRating` (`server/src/modules/catalog/product-stats.service.ts`).

- [x] **5C.1** `server`: Review model with `pending | approved | rejected | hidden` (§3.16, §4.15.1), list + summary (approved only, plus the caller's own as `mine`), `PUT/DELETE /reviews/me`, votes, Buyer badge rule, rating recalculation on approval.
- [x] **5C.2** `client`: Summary + histogram, sort and star filter, review list with votes, write / edit / delete dialogs (`ResponsiveDialog`), the posted toast, the **Your review · In review** card on top.

**Done when:** a new review shows only to its author as In review; seeded approved reviews show to everyone.

---

## Task 5D: Questions and answers

Branch `feat/5d-questions` · PR `Questions and answers with approval`

Boards: `Product` (questions), `ProductQuestion`, `ProductQuestionInReview` + their `Mobile…`

> From 5A: the rating row still needs the "N questions ›" pill.

> From 5B: add the "Questions" tab to `TABS` in `client/widgets/product-page/section-tabs.tsx`.

- [x] **5D.1** `server`: Question / Answer with the same states, embedded first 2 answers, more answers paging, votes, answer badges; notifications per §4.15.1.
- [x] **5D.2** `server`: Delete your own question or answer (`DELETE /questions/:id`, `/answers/:id`).
- [x] **5D.3** `client`: Delete in your own post's menu; ask and answer dialogs, the thread rail (**one continuous line ending at the last elbow**, §12.4), votes, "Show more answers", the **Your question · In review** card.

**Done when:** the rail looks right at 3× zoom on both boards; new questions and answers stay In review for their author.

> Left for later: "someone answered a question you answered" (§4.19 `qa`) is not sent yet; add it with the approval queue (10E).

---

## Task 5E: Save to lists (heart)

Branch `feat/5e-save-to-list` · PR `Heart and save to list`

Boards: `ProductCard`, `Product`, `MobileProduct`, `Toasts`

> From 5A: the product page's heart is a disabled placeholder, like the cards'; the rail still needs the save to list button.

- [x] **5E.1** `server`: `FavoriteList` (Favorites default + custom lists), save / remove endpoints.
- [x] **5E.2** `client`: The heart on every card and on the product page (pop + burst after saving), "Save to list" sheet when custom lists exist, the "Saved to Favorites · Change" toast; signed out → sign in and back.

**Done when:** saving works from cards and the product page; the list page itself comes in 8F.

---

## Task 5F: Compare

Branch `feat/5f-compare` · PR `Compare tray and page`

Boards: `ProductCompareTray`, `Compare`, `MobileCompare`

> From 5A: the rail still needs the compare button.

- [x] **5F.1** `server`: `GET /products/compare?ids` (§7.3).
- [x] **5F.2** `client`: The Compare toggle on cards and the product page's action rail, the compare tray (localStorage, same leaf category, 4 desktop / 3 phone, replace prompt), `/compare` (framed table on desktop, grey tiles on phones, Best markers).

- [x] **5F.3** `client`: Owner (2026-12-21): digits in RTL titles are Yekan Bakh **Bold**, as bold as the letters around them.

**Done when:** 2–4 products of one leaf category compare like the boards; the add control hides when full.

> Left for 7A: the "Add to cart" buttons on `/compare` are the product page's disabled placeholder.

---

## Task 5G: AI review summary

Branch `feat/5g-review-summary` · PR `AI review summary`

Boards: `Product`, `MobileProduct` (reviews)

> From 5C: the boards show a lavender "Review summary" pill in the rating row and a "Written by AI from N reviews" card, but the PRD has no rule, endpoint or data for it. The owner decides first: build it (with Gemini, §8.3) or drop it from the boards.

- [x] **5G.1** `docs`: How it is made, when it is refreshed, its API (§4.15, §7.3).
- [x] **5G.2** `server` `client`: The summary, the pill and the card.

- [x] **5G.3** `client`: Owner (2026-12-20): like/dislike move to the top end of reviews and questions, with a smaller phone hover; on phones "Write a review" and "Ask a question" move into their section title rows.

**Done when:** the pill opens a summary made from the product's approved reviews.

---

## Task 5H: Translated reviews, questions and answers

Branch `feat/5h-post-translations` · PR `Translate reviews, questions and answers into every language`

> Owner, 2026-12-20: people write reviews, questions and answers in any language; the server translates each into the 4 locales with Gemini, and the product page shows them in the page's language.

- [x] **5H.1** `docs`: PRD §3.16, §4.15, §4.16, §7.3: which fields are translated (review title, pros, cons, body; question and answer body), when (on save, after commit), what shows until it is done (the original), and whether a "Translated · Show original" toggle is wanted.
- [x] **5H.2** `server`: a Gemini `TRANSLATE_DRIVER` (only `fake` exists), stored `L10n` text plus the original language, lists resolved to the page's language, an edit translates again, a failure keeps the original; seed data in all 4 locales.
- [x] **5H.3** `owner`: `GEMINI_API_KEY` in `server/.env` (PRD §15.3; there already, tested 2026-12-21). Set `TRANSLATE_DRIVER=gemini` there too: `fake` only adds a prefix.
- [x] **5H.4** `client`: lists and the own-post cards show the page's language (and the toggle, if 5H.1 wants it).
- [x] **5H.5** `server` `client`: the product description too: translated when first opened in a language it lacks; the specifications with their units; both without the toggle (owner, 2026-12-21).
- [x] **5H.6** `client`: "Read more" only when there is more; the phone description ends between two lines; language and bell in the product page's phone bar, its buttons evenly spaced (owner, 2026-12-21).

**Done when:** a review written in Persian reads in English on `/p/…` and in Persian on `/fa/p/…`.
