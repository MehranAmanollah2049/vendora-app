# Phase 10: Admin panel

> **Goal:** every admin panel page (`/admin`), desktop and phone, as approved. One task per page.
> **PRD:** §12.8, §14.6, §4.1, §4.13, §4.14, §4.15.1, §4.23, §4.25, §7.3 (Admin).
> Shared panel rules as in phase 08, plus: **every table whose rows open a page ends with the chevron column**; queues show the amber "Auto-approval in m:ss" pill only while auto-process is on (the timer itself comes in 11A).
> **People and stores show their picture everywhere** (owner, 2026-12-23): every user (tables, detail pages, authors in queues, the audit log) shows their profile photo through `Initials` (initials without one), and every store its logo through `StoreLogo`, as on the storefront and user panel; the API returns `avatarUrl` / `logo` with each.

---

## Task 10A: Panel shell and dashboard

Branch `feat/10a-admin-dashboard` · PR `Panel shell and dashboard`

Boards: `Admin`, `AdminDashboard`, `AdminDashboardEmpty`, `MobileAdmin`, `MobileAdminDashboard`, `MobileAdminDashboardEmpty`

- [x] **10A.1** `server`: Admin guard, `GET /admin/summary` (Auto-process state + queue counts for the frame), `GET /admin/dashboard` (KPIs, GMV chart, waiting counts, top stores, commissions).
- [x] **10A.2** `client`: Admin sidebar (Auto-process strip, nav with queue counts), phone menu page, dashboard with "Waiting for you".

**Done when:** the dashboard matches both boards with seeded data and on a fresh install.

---

## Task 10B: Orders and shipments

Branch `feat/10b-admin-orders` · PR `Orders and shipments`

Boards: `AdminOrders`, `AdminOrdersEmpty`, `AdminOrder`, `MobileAdminOrders`, `MobileAdminOrdersEmpty`, `MobileAdminOrder`

- [x] **10B.1** `server`: `GET /admin/orders`, shipments, order detail; Vendora shipments through the 9F endpoints under `/admin/vendora/shipments`.
- [x] **10B.2** `client`: Orders / Shipments tabs, search, read-only detail; seller actions on Vendora's own shipments.
- [ ] `client`: Cancel on Vendora's own shipment from the order page (the API has it under `/admin/vendora/shipments/:id/cancel`; the boards show only the next-step button, so 10B left it out).
- [x] `client`: The order page doesn't update live when a store or auto-process moves a shipment (it refetches on entry and after the admin's own action); add an admin realtime event with 11A. Done: every shipment step, delivered and cancelled included, sends `queue.updated`.

**Done when:** an admin ships a Vendora shipment like a seller does.

---

## Task 10C: Products and review queue

Branch `feat/10c-admin-products` · PR `Products, review queue and merge`

Boards: `AdminProducts`, `AdminProductsEmpty`, `AdminProduct`, `MobileAdminProducts`, `MobileAdminProductsEmpty`, `MobileAdminProduct`

- [x] **10C.1** `server`: Products by status, approve / reject (reason) / hide, admin create / edit with the 9C wizard, merge (§4.1).
- [x] **10C.3** `server` (from 9B): approve or reject a seller color (`Product.colors[].status`, PRD §4.2): approving sets it `approved` and its `pending` offers `active` (refresh the stats, record prices), and shows its label and hex on the product page and in filters (`product-detail`, `variant-label`, under the nearest category color by hue); rejecting removes the color, its variants and offers.
- [x] **10C.4** `server` (from 9C): approving a seller's submission (`createdBy.storeId`) sets the store's `pending` offers on it `active` (refresh the stats, record prices); its new colors came in `approved` with it. Rejecting keeps the offers `pending` and sets `rejectReason`, which the seller sees in My products and can edit and resubmit (`PATCH /seller/products/:id`, 9E).
- [x] **10C.2** `client`: Status tabs (In review first), product review page (duplicate check, specs, colors, description), Approve / Reject, merge dialog.

- [x] `server` + `client` (owner, 2026-12-24): search and an "Added by" filter on Products; every action asks first and its toast has Undo (`/reopen`, `/colors/:value/reopen`); merge and a rejected color can't be undone.
- [x] `client`: the amber "Auto-approval in m:ss" pill on queue rows and the review page (auto-process doesn't pick submissions up yet; with 11A).
- [ ] `server`: Undo of an approval or rejection leaves the seller's notification as it was; send a correction if undos turn out common.
- [x] `client`: the other panels' own `TabButton` copies (user panel, seller offers, products, reviews) still widen while their counts roll up; reuse the reserved-width pill of `views/seller/shipments-view.tsx`. Done: the shared `TabCount` pill.

**Done when:** a seller's submission from 9C is approved and goes live.

---

## Task 10D: Edit suggestions

Branch `feat/10d-admin-suggestions` · PR `Edit suggestions`

Boards: `AdminSuggestions`, `AdminSuggestionsEmpty`, `MobileAdminSuggestions`, `MobileAdminSuggestionsEmpty`

- [x] **10D.1** `server`: Suggestions queue, approve / reject.
- [x] **10D.2** `client`: Now / Suggested side by side (suggested tinted green), Approve / Reject.
- [x] **10D.3** `server` (from 9E): edit suggestions (`ProductEditSuggestion`, PRD §3.9): approving a `title` or `description` one sets that field's `en` to its `text`; a `images` or `specs` one is a note the admin applies by editing the product first; rejecting keeps a `reason`. Both refresh the seller's My products and sidebar badge.

- [x] `server` + `client`: Undo on every decision (`POST /admin/suggestions/:id/reopen` puts an applied title or description back); the seller is notified (`suggestion.approved` / `suggestion.rejected`).
- [x] `client`: the amber "Auto-approval in m:ss" pill on waiting cards (with 11A, as Products).
- [ ] `client`: approving changes only the English text; the other languages keep their old translation until an admin edits the product (Translate all).

**Done when:** an approved suggestion changes the live product.

---

## Task 10E: Reviews and Q&A

Branch `feat/10e-admin-moderation` · PR `Reviews and Q&A approval`

Boards: `AdminModeration`, `AdminModerationAnswers`, `AdminModerationRejected`, `AdminModerationEmpty`, `MobileAdminModeration`, `MobileAdminModerationEmpty`

> From 5D: approving a question or an answer is `approveQuestion` / `approveAnswer` (`server/src/modules/questions/question-approval.service.ts`; they notify and update `answerCount`). Rejecting or hiding a public answer must call `refreshAnswerCount`. Still to send: "someone answered a question you answered" (§4.19).

> From 5C: after a status change call `refreshRatings` (`server/src/modules/reviews/review.service.ts`) in the same transaction; it updates the product's and the store's rating. `review.approved` notifications still store the English product title (note in `notification.types.ts`).

- [x] **10E.1** `server`: `/admin/moderation/:type` list + approve / reject / hide / show, reports, notifications, rating and count updates (§4.15.1); every post with `original` (§4.15.3).
- [x] **10E.2** `client`: Reviews / Questions / Answers tabs with counts, Pending / Approved / Rejected / Hidden filter, item cards with reports, Reject (reason presets) + Approve, both 36px; "Translated · Show original" on every post (`useOriginal`).

- [x] `server` + `client`: Undo on every decision (`/reopen`; Hide ↔ Show), "decided by" line (`decidedBy`, `decidedAt` on posts), `answer.added` to the others who answered, `report.created` to every admin.
- [x] `client`: the amber "Auto-approval in m:ss" pill on waiting posts (with 11A, as Products).
- [ ] `server` + `client`: a reported post the admin keeps has no "Dismiss reports"; its reports stay open until it is hidden.

**Done when:** approving a pending review makes it public and notifies its author; rejecting shows the reason in the author's account.

---

## Task 10F: Categories and attributes

Branch `feat/10f-admin-categories` · PR `Category tree and attribute builder`

Boards: `AdminCategories`, `AdminCategoriesEmpty`, `MobileAdminCategories`, `MobileAdminCategoriesEmpty`

- [x] **10F.1** `server`: Categories CRUD + reorder, attribute builder (types, options, units, flags, groups), safe edits for categories in use.
- [x] **10F.2** `client`: Tree with drag reorder, attribute builder, "Start the tree" empty state.

- [ ] `client`: a category's icon and photo can't be set from the page yet (the API takes `icon` and `image`); add an icon picker and the photo upload when Home content (10K) needs them.
- [ ] `client`: drag moves a category among its siblings only; moving it to another parent isn't offered.

**Done when:** a new attribute appears in the 4B filters and the 9C wizard.

---

## Task 10G: Brands

Branch `feat/10g-admin-brands` · PR `Brands`

Boards: `AdminBrands`, `AdminBrandsEmpty`, `MobileAdminBrands`, `MobileAdminBrandsEmpty`

- [x] **10G.1** `server`: Brands CRUD, featured order.
- [x] **10G.2** `client`: Brands table, form dialog with Translate all.
- [ ] `client`: the featured row can't be reordered by drag; "Feature on home" adds a brand at the end and "Remove from home" closes the gap (`featuredOrder` takes any place 1–16, so a drag list can come with Home content, 10N).
- [ ] `server`: `Brand.categoryIds` is read nowhere (menus and filters use live products), so the admin API leaves it out and the Categories column shows the leaves its products sit in; drop the field or use it for the seller wizard's brand list (`new-product.service.ts` shortcut).

**Done when:** a new brand shows in the brand index once it has live products.

---

## Task 10H: Vendora offers

Branch `feat/10h-admin-vendora-offers` · PR `Vendora offers`

Boards: `AdminVendoraOffers`, `AdminVendoraOffersEmpty`, `MobileAdminVendoraOffers`, `MobileAdminVendoraOffersEmpty`

- [x] **10H.1** `server`: The 9D offer endpoints for the platform store.
- [x] **10H.3** (owner, 2026-12-24): "Sell a product" opens the 9B Sell flow for Vendora (`/admin/offers/sell`), with its endpoints under `/admin/vendora`; Vendora's new colors are approved at once; "Edit product" replaces "Suggest an edit". The page is the 9D page with the board's title, intro and empty state (no KPI tiles).
- [x] **10H.2** `client`: The 9D page in the admin shell.

**Done when:** admins manage Vendora's offers like a seller.

---

## Task 10I: Requests

Branch `feat/10i-admin-requests` · PR `Seller and admin requests`

Boards: `AdminRequests`, `AdminRequestsEmpty`, `MobileAdminRequests`, `MobileAdminRequestsEmpty`

- [x] **10I.1** `server`: Approve (creates the store or the admin role) / reject with reason, notifications.
- [x] **10I.2** `client`: Waiting request cards, decided list with chevrons.
- [x] **10I.3** `server`: **Close-store requests** (`type: close_store`, PRD §4.23): approve deletes the store and everything only it owns (offers + price history, discount codes, store likes, products no other store sells with their variants, reviews, Q&A and list/visit entries), keeps orders/shipments/ledger as history, unsets `User.storeId`, notifies; refused with `409 STORE_BUSY` while a shipment is not `delivered`/`cancelled`. Reject needs a reason and notifies. One service function, so 11C reuses it.
- [x] **10I.4** `client`: Close-store requests in the same queue (type filter, a "Close store" card showing the store name and its open shipments), approve behind a red confirm that says what gets deleted, reject with reason.

- [x] `client`: decided rows open the user's page (chevron column, built with 10J).
- [ ] `server` + `client`: an approval has no Undo (it opened a store, made an admin or deleted a store), so it asks in a confirm first; a rejection has Undo (`/reopen`).
- [ ] `server`: a closed store's remaining available balance stays in its account (PRD §4.23 open question; proposal: pay it out as a simulated withdrawal on approval).
- [x] `client`: the amber "Auto-approval in m:ss" pill on waiting cards (with 11A, as Products).

**Done when:** a request from 8K turns its user into a seller with a store, and a close-store request, once approved, removes the store from the site while its past orders stay readable.

---

## Task 10J: Users

Branch `feat/10j-admin-users` · PR `Users`

Boards: `AdminUsers`, `AdminUser`, `MobileAdminUsers`, `MobileAdminUser`

- [x] **10J.1** `server`: `GET /admin/users`, `PATCH /admin/users/:id { role, status }` (never yourself), user detail (orders, wallet, store). A role change sends the user a `security` notification (§4.19) and `me.updated` (§8.1).
- [x] **10J.2** `client`: Users table with the chevron column, detail with role change and deactivate.

- [ ] `client`: the wallet panel on the user page has no Adjust button yet (adjustments come with 10M).

**Done when:** a deactivated user can't sign in; role changes take effect at once.

---

## Task 10K: Stores

Branch `feat/10k-admin-stores` · PR `Stores`

Boards: `AdminStores`, `MobileAdminStores`

- [x] **10K.1** `server`: Stores list, suspend / activate (hides their offers).
- [x] **10K.2** `client`: Stores table with chevrons, suspend dialog, store detail.

- [x] `server` + `client`: a suspended store's seller gets no notification, and the seller panel shows no "suspended, read-only" banner (writes already answer `403 STORE_SUSPENDED`). Done: `store.suspended` / `store.activated` and a banner over the seller panel.

**Done when:** suspending a store hides its offers from the storefront.

---

## Task 10L: Discount codes

Branch `feat/10l-admin-codes` · PR `Platform discount codes`

Boards: `AdminCodes`, `AdminCodesEmpty`, `MobileAdminCodes`, `MobileAdminCodesEmpty`

- [x] **10L.1** `server`: Platform codes CRUD, usage stats, announce.
- [x] **10L.2** `client`: The 9H page for platform codes.

**Done when:** a platform code works at checkout and can be announced.

---

## Task 10M: Finance

Branch `feat/10m-admin-finance` · PR `Finance`

Boards: `AdminFinance`, `AdminFinanceEmpty`, `MobileAdminFinance`, `MobileAdminFinanceEmpty`

- [x] **10M.1** `server`: Summary + charts, ledger explorer, withdrawals approve / reject, adjustments (§4.25).
- [x] **10M.2** `client`: Summary cards and charts, ledger, withdrawals queue, adjustment dialog.

**Done when:** a seller's withdrawal from 9G is approved and the ledger balances.

---

## Task 10N: Home content

Branch `feat/10n-admin-home-content` · PR `Home banners`

Boards: `AdminHomeContent`, `AdminHomeContentEmpty`, `MobileAdminHomeContent`, `MobileAdminHomeContentEmpty`

- [x] **10N.1** `server`: Banners CRUD + reorder, placements (home, search).
- [x] **10N.2** `client`: Banner rows with switch, ⋯ and drag reorder; banner form with upload.

**Done when:** banner changes show on the home page and in the search panel.

---

## Task 10O: Settings

Branch `feat/10o-admin-settings` · PR `Settings and Vendora store`

Boards: `AdminSettings`, `MobileAdminSettings`

- [x] **10O.1** `server`: `GET|PATCH /admin/settings` (auto-process switch + interval saved, commission, shipping fee, free-shipping threshold, payment timeout), Vendora store settings, `POST /admin/demo/reset`.
- [x] **10O.2** `client`: Settings sections, Save changes at the top (bottom bar on phones), Reset demo data with the confirm phrase.

**Done when:** fee changes apply at checkout; Reset demo data restores the seed.

---

## Task 10P: Audit log

Branch `feat/10p-admin-audit` · PR `Audit log`

Boards: `AdminAudit`, `AdminAuditEmpty`, `MobileAdminAudit`, `MobileAdminAuditEmpty`

- [x] **10P.1** `server`: Audit entries for every admin action, filters.
- [x] **10P.2** `client`: Filterable list.

**Done when:** every admin action of this phase appears in the log.
