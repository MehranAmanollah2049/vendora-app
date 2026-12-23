# Phase 09: Seller panel

> **Goal:** every seller panel page (`/seller`), desktop and phone, as approved. One task per page.
> **PRD:** §12.7, §14.6, §4.1–4.3, §4.13.1, §4.14, §4.15.1, §4.24, §7.3 (Seller).
> Shared panel rules as in phase 08 (desktop pagination, phone load-more, ⋯ menus, empty states, chevrons on rows that open a page).

---

## Task 9A: Panel shell and dashboard

Branch `feat/9a-seller-dashboard` · PR `Panel shell and dashboard`

Boards: `Seller`, `SellerDashboard`, `SellerDashboardEmpty`, `MobileSeller`, `MobileSellerDashboard`, `MobileSellerDashboardEmpty`

- [x] **9A.1** `server`: Seller guard (store required), `GET /seller/dashboard` (KPIs for 7 / 30 days, sales chart, low stock, latest shipments).
- [x] **9A.2** `client`: Seller sidebar (store, rating or "New store", Available + Withdraw strip), phone menu page; dashboard with chart hover and the "Get your store ready" checklist for new stores.
- [x] **9A.3** `server`: `GET /seller/summary` for the panel frame (store, balance, badges), added on the way.
- [x] **9A.4** `client`: loading states across the user and seller panels (owner, 2026-12-23): a skeleton wherever something would be blank while loading (text via `LoadingText`, detailed order skeletons, tab count pills), and new content fades in over its skeleton (`Swap`).

**Done when:** `mehranamanollah3040@gmail.com` (TechHub) sees real KPIs; a new store sees the checklist and honest zeros.

---

## Task 9B: Sell a product (existing catalog item)

Branch `feat/9b-seller-sell` · PR `Sell a catalog product`

Boards: `SellerSell`, `SellerSellEmpty`, `SellerProduct`, `MobileSellerSell`, `MobileSellerSellEmpty`

> From 5B: adding an offer or changing its price calls `recordPrices` (`server/src/modules/catalog/price-history.service.ts`), after the commit.

- [x] **9B.1** `server`: `GET /seller/catalog?q&category`, `POST /seller/offers` per variant, add a variant, add a color (admin-checked).
- [x] **9B.2** `client`: Search with "Try" chips → hits → pick variants → offer form per variant; Publish at the top (desktop) / bottom bar (phone); Add a color dialog.

- [x] **9B.3** `server`: A seller's new color waits for an admin (owner, "admin-checked"): it goes on `Product.colors` as `pending`, offers on it are created `pending` (a new offer status every public query already leaves out) and its variants stay off the product page; `GET /seller/catalog/:id` and `POST /seller/products/:id/variants` added on the way (PRD §3.6, §3.8, §7.3).

**Done when:** a seller starts selling an existing product and the offer appears on its product page.

---

## Task 9C: Create a product

Branch `feat/9c-seller-new-product` · PR `New product wizard`

Boards: `SellerNewProduct`, `MobileSellerNewProduct`

- [x] **9C.1** `owner`: Gemini key for Translate all: done in 0H (`GEMINI_API_KEY`; there is no `TRANSLATE_DRIVER` since 8I).
- [x] **9C.2** `server`: `POST /seller/products` with variants and offers, attribute validation, duplicate check (`dryRun`), transparent photo check, `POST /translate`.
- [x] **9C.3** `client`: The 7-step wizard (category tree picker, details, colors / variants, photos, description with Translate all, offers, review + duplicates); `l10n-field` component.
- [x] **9C.4** `client` (from 9B): the way in from the sell page: the "Can't find your product? Create a new product" card under the search and the "Create a product" button in its no-hits state (boards `SellerSell`, `MobileSellerSell`), left out of 9B while the wizard didn't exist.

**Done when:** a new product is submitted as "In review" (admins decide in 10C).

---

## Task 9D: My offers

Branch `feat/9d-seller-offers` · PR `My offers`

Boards: `SellerOffers`, `SellerOffersEmpty`, `MobileSellerOffers`, `MobileSellerOffersEmpty`

> From 7C: a new sale on an offer sets `saleSold: 0`, and changing its stock never goes below `reserved`.
>
> From 5B: adding an offer or changing its price calls `recordPrices` (`server/src/modules/catalog/price-history.service.ts`), after the commit.

- [x] **9D.1** `server`: Offers list with tabs and counts, edit, pause, delete, bulk actions, stock stepper; every price change writes a `PricePoint` (price history, 5B) and updates the cached stats (5A.2).
- [x] **9D.3** (from 9B): offers can be `pending` (on a seller color in review, PRD §3.8): show them with the In review pill, keep them out of pause/resume until the color is approved; after Publish, 9B stays on the product page (the board goes to My offers).
- [x] **9D.2** `client`: Tabs, search, table (desktop) / rows (phone), edit dialog from ⋯, − / + stock stepper, bulk bar.

**Done when:** editing price, stock and status works from both layouts.

---

## Task 9E: My products

Branch `feat/9e-seller-products` · PR `Submissions and edit suggestions`

Boards: `SellerProducts`, `SellerProductsEmpty`, `MobileSellerProducts`, `MobileSellerProductsEmpty`

- [x] **9E.1** `server`: Submissions with status and reason, edit and resubmit, edit suggestions for live products.
- [x] **9E.3** `client` (from 9B): the "Suggest an edit" button on the sell page's product head (board `SellerProduct`) opens the suggestion form.
- [x] **9E.2** `client`: Submissions and Edit suggestions tabs with their empty states, the In review pill (no timer).

- [x] **9E.4** `server`: the demo seed gives TechHub a submission in review, a rejected one and three edit suggestions (in review, approved, rejected), so My products shows every state; `badges.products` on `GET /seller/summary` for the sidebar count, added on the way.

**Done when:** a rejected submission shows its reason and can be resubmitted.

---

## Task 9F: Shipments

Branch `feat/9f-seller-shipments` · PR `Shipments and next step`

Boards: `SellerShipments`, `SellerShipmentsEmpty`, `SellerShipment`, `MobileSellerShipments`, `MobileSellerShipmentsEmpty`, `MobileSellerShipment`, `EmailOrderShipped`, `MobileEmailOrderShipped`

- [x] **9F.1** `server`: `POST /seller/shipments/:id/status` (next status only), tracking number rules (§4.13.1), cancel, `sale_released` on delivered; buyer notifications and the **order on the way email** (§4.19).
- [x] **9F.3** `server`: Point the `shipment.created` notification link at the seller's shipment (now `/`, marked `shortcut:` in `payment.service.ts`).
- [x] **9F.2** `client`: Active / Delivered / Cancelled tabs, detail with timeline, items and net / commission, next-step button, tracking dialog (prefilled), live updates.
- [ ] `server`: correcting the tracking number while `sending` leaves a `history` note (§4.13.1); not done in 9F because a history entry with the same status would move the buyer's "since" time and step times.

**Done when:** a seller moves a shipment to delivered; the buyer's order page and email follow.

---

## Task 9G: Earnings and withdrawals

Branch `feat/9g-seller-earnings` · PR `Earnings and withdrawals`

Boards: `SellerEarnings`, `SellerEarningsEmpty`, `MobileSellerEarnings`, `MobileSellerEarningsEmpty`

- [x] **9G.1** `server`: `GET /seller/earnings`, ledger, `POST /seller/withdrawals` (§4.24).
- [x] **9G.2** `client`: Available card with Withdraw (disabled at $0 with a tooltip), Pending / Lifetime / Commission, withdrawals list, ledger tabs.

- [x] **9G.3** `server`: the demo seed posts store ledgers (`sale_pending` for paid/checking/sending shipments, `sale_released` for delivered, with commission and shipping entries) so seeded stores show a real Available and Pending; found in 9A, where TechHub reads $0 for both.

**Done when:** a withdrawal request waits for the admin (10M).

---

## Task 9H: Discount codes

Branch `feat/9h-seller-codes` · PR `Discount codes`

Boards: `SellerCodes`, `SellerCodesEmpty`, `MobileSellerCodes`, `MobileSellerCodesEmpty`

- [x] **9H.1** `server`: Store codes CRUD, usage, announce once (§4.14.1).
- [x] **9H.2** `client`: Codes list, form dialog with searchable scope pickers, Announce to buyers.

**Done when:** a store code works at checkout (7D) and its announcement reaches past buyers.

---

## Task 9I: Reviews and questions

Branch `feat/9i-seller-reviews` · PR `Reviews and questions`

Boards: `SellerReviews`, `SellerReviewsTab`, `SellerAnswer`, `SellerReviewsEmpty`, `MobileSellerReviews`, `MobileSellerReviewsTab`, `MobileSellerAnswer`

- [x] **9I.1** `server`: `GET /seller/questions`, `GET /seller/reviews`, `POST /seller/reports` (§7.3, §4.15.1); every post with `original` (§4.15.3).
- [x] **9I.2** `client`: Questions / Reviews tabs, filters in one 38px row (All / 5 stars / 1–4 stars + product dropdown), rating summary, review cards with Report, answer dialog, pending answers In review; "Translated · Show original" on every post (`useOriginal`).

**Done when:** a seller answers a question (it waits for approval) and reports a review.

---

## Task 9J: Store settings

Branch `feat/9j-seller-store` · PR `Store settings`

Boards: `SellerStore`, `MobileSellerStore`

- [x] **9J.1** `server`: `GET|PATCH /seller/store` (returns, description, contact, address), logo upload.
- [x] **9J.2** `client`: Store card (logo, name, link) with an Edit store dialog for logo and name, read-only store link (`NEXT_PUBLIC_APP_URL` host) with copy, Returns chips, description with Translate all, Save changes at the top (phones: the app bar's Save, as PRD §12.7 and `MobileSellerStore`).

**Done when:** changes show on the public store page (6B).
