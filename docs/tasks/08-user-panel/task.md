# Phase 08: User panel

> **Goal:** every user panel page (`/account`), desktop and phone, as approved. One task per page.
> **PRD:** §12.6, §14.6 (panel rules: desktop pagination, phone load-more), §4.6–4.7, §4.10, §4.12, §4.19, §4.22–4.23, §5.
> Shared panel rules for every task: white panels, outlined dot badges, ⋯ menus, desktop pagination (20, `?page=`), **phones load more on scroll** with "Loading more…", empty states, animated numbers.

---

## Task 8A: Panel shell and phone account home

Branch `feat/8a-account-shell` · PR `Panel shell and phone account home`

Boards: `Account`, `MobileAccount`, `MobileAccountGuest`

- [x] **8A.1** `server`: `GET /me/summary` (wallet balance, order tile counts, badge counts).
- [x] **8A.2** `client`: `account` layout: 272px sidebar (profile, black wallet strip, nav with badges, Sign out); phone account home (iPhone-Settings style groups) and the signed-out Account tab; guard.

**Done when:** every nav item routes; the phone home matches `MobileAccount` and `MobileAccountGuest`.

---

## Task 8B: Dashboard

Branch `feat/8b-account-dashboard` · PR `Dashboard`

Boards: `AccountOverview`, `AccountOverviewEmpty`, `MobileAccountDashboard`, `MobileAccountOverviewEmpty`

- [x] **8B.1** `server`: Active orders with per-shipment status for the dashboard.
- [x] **8B.2** `client`: "Hi, name", wallet card + order tiles, Active orders with the mini stepper, Recently viewed, Sell on Vendora card; empty state.

**Done when:** matches both boards with a buyer that has orders and a new buyer.

---

## Task 8C: Orders

Branch `feat/8c-account-orders` · PR `Orders list`

Boards: `AccountOrders`, `AccountOrdersEmpty`, `MobileAccountOrders`, `MobileAccountOrdersEmpty`

- [x] **8C.1** `server`: `GET /me/orders?tab&q&page` with counts per tab.
- [x] **8C.2** `server`: Unpaid orders: `POST /orders/:id/payment/retry` (Pay $X). `POST /orders/:id/cancel` already exists (7E).
- [x] **8C.3** `client`: Tabs with counts, search by number, order cards (shipment lines, thumbnails, Pay / Cancel for unpaid, Write a review for delivered).
- [x] **8C.4** `client`: The top progress bar is for page navigations only (owner, 2026-12-22): every other wait shows a spinner where it happens (`BusyMark` beside counts and titles, spinners on sign out, mark all read, cancel order, the map pin), and lint keeps `startProgress` inside `lib/progress`.
- [ ] **8C.5** `client`: The heart's direct save, store likes and review/question votes no longer show the top bar while they wait; their pop plays when the answer comes. Decide with the owner whether they need their own pending look.

**Done when:** each tab lists the right orders; phone loads more on scroll.

---

## Task 8D: Order detail

Branch `feat/8d-account-order` · PR `Order detail, tracking and cancel`

Boards: `AccountOrder`, `AccountOrderUnpaid`, `MobileAccountOrder`

- [x] **8D.3** `client`: Point the result page's "Track your order" and the `order.paid` / `order.refunded` notification links at the order page (now `/account` and `/checkout/result`, marked `shortcut:`).
- [x] **8D.1** `server`: `GET /me/orders/:id` (built as fields added to `GET /orders/:id`, which the result page already used), cancel shipment (paid / checking) with refund to the wallet (§4.12), pay an unpaid order again.
- [x] **8D.2** `client`: Shipment cards with the 4-step stepper and times, tracking row with copy (from sending), cancel dialog with reason, address and payment blocks, live updates.

- [x] `server` + `client`: A discount code on an unpaid order (owner, 2026-12-25): `PUT`/`DELETE /orders/:id/discount`, the "Discount code" panel on the order page; the unpaid timers' digits roll, on the order page and the Orders cards.
- [x] `client`: Every dialog keeps its content as it was while it closes (owner, 2026-12-25): `ResponsiveDialog` holds it until it is gone.

**Done when:** cancelling refunds the wallet and updates the page live.

- [ ] **8D.4** `client`: Shipment items have no color dot: shipments keep only `variantLabel`, not the variant's hex. Snapshot `hex` at checkout if the owner wants the dot.
- [x] **8D.5** `server`: Tell the store's owner when a buyer cancels their shipment (a `shipment.cancelled` notification) once the seller panel has a shipment page to link to (9F). Done: `shipment.buyer_cancelled` to the store's owner.

---

## Task 8E: Wallet

Branch `feat/8e-account-wallet` · PR `Wallet and top up`

Boards: `AccountWallet`, `AccountWalletEmpty`, `MobileAccountWallet`, `MobileAccountWalletEmpty`

- [x] **8E.1** `server`: Top up through MockGateway (deposit webhook), `GET /wallet` (balance, last 30 days), transactions.
- [x] **8E.2** `client`: Black balance card, Last 30 days, Top up panel (chips, limits), transactions with filters.

**Done when:** a mock top-up raises the balance live; numbers animate.

- [x] Notify the buyer when a top-up lands (`payments` category, "$X added to your wallet", as on the `AccountNotifications` board), with 8J. Done: `wallet.topped_up`.

---

## Task 8F: Lists

Branch `feat/8f-account-lists` · PR `Saved lists`

Boards: `AccountLists`, `AccountListsEmpty`, `AccountList`, `MobileAccountLists`, `MobileAccountListsEmpty`

- [x] **8F.1** `server`: Lists CRUD, move item between lists.
- [x] **8F.2** `client`: List cards (mosaic, Default pill, ⋯ rename / delete), New list, list page with Move and remove.

**Done when:** items saved in 5E show up and can be moved and removed.

---

## Task 8G: Recent visits

Branch `feat/8g-account-visits` · PR `Recent visits`

Boards: `AccountVisits`, `AccountVisitsEmpty`, `MobileAccountVisits`, `MobileAccountVisitsEmpty`

- [x] **8G.1** `server`: Remove one, clear all (7 days, 20 max).
- [x] **8G.2** `client`: Cards grouped by day with Remove, Clear all.

**Done when:** visits from product pages appear grouped by day.

---

## Task 8H: Addresses

Branch `feat/8h-account-addresses` · PR `Addresses`

Boards: `AccountAddresses`, `AccountAddressesEmpty`, `MobileAccountAddresses`, `MobileAccountAddressesEmpty`

- [x] **8H.1** `server`: Set default, delete (Undo toast).
- [x] **8H.2** `client`: Address cards with ⋯ (Edit / Set as default / Delete), Add address with the 7B `AddressForm` + map.

**Done when:** the default address is the one "Deliver to" and checkout pick first.

---

## Task 8I: Reviews and questions

Branch `feat/8i-account-reviews` · PR `My reviews and questions`

Boards: `AccountReviews`, `AccountReviewsEmpty`, `AccountQuestions`, `MobileAccountReviews`, `MobileAccountReviewsEmpty`, `MobileAccountQuestions`

- [x] **8I.1** `server`: `GET /me/reviews`, `GET /me/questions` with status and reason, each post with `original` (PRD §4.15.3).
- [x] **8I.2** `client`: Tabs with counts, review cards with Edit / Delete and the **In review / Rejected / Hidden** pills with reasons, questions with their answers; "Translated · Show original" on every post (`useOriginal`).
- [x] **8I.3** `server`: `PATCH /questions/:id`, `PATCH /answers/:id`: edit your own; it goes back to In review (owner, 2026-12-22).
- [x] **8I.4** `client`: questions get Edit / Delete in the panel; on the product page the pending review card's Edit becomes a ⋯ menu (Edit, Delete), the edit dialog loses Delete, and own questions and answers get Edit in their ⋯ menu (owner, 2026-12-22).
- [x] **8I.5** `client`: delete confirms use a red main action (`Button` variant `destructive`), and every panel page refetches its data on entry (owner, 2026-12-22).
- [x] **8I.6** `server` + `client`: the fake translator and `TRANSLATE_DRIVER` are gone: Gemini translates every post (kept in the database), and the author's channel gets `review.updated` / `qa.updated` once a translation is saved, so "Translated" shows without a reload; unread notifications lose their grey fill (owner, 2026-12-22).
- [x] **8I.7** `server`: Groq answers translations and review summaries when Gemini fails (429 once its free quota is used up, a timeout) or has no key (`GROQ_API_KEY`, `GROQ_MODEL`); voice search stays Gemini only (owner, 2026-12-22).
- [x] **8I.8** `client`: questions (product page, account panel) and store-page reviews keep the line breaks they were written with, like reviews and answers already did (owner, 2026-12-22).

**Done when:** each state from §4.15.1 shows with its pill and reason.

---

## Task 8J: Notifications

Branch `feat/8j-account-notifications` · PR `Notifications and settings`

Boards: `AccountNotifications`, `AccountNotificationsEmpty`, `AccountNotificationSettings`, `MobileAccountNotifications`, `MobileAccountNotificationsEmpty`

- [x] **8J.1** `server`: Category filter, settings toggles (`orders`, `payments`, `qa`, `reviews`, `promotions`, `security`…).
- [x] **8J.2** `client`: All / Unread / Settings tabs, category chips (on phones one sideways-scrolling row of the same chips that brings the chosen one into view, owner 2026-12-22, in place of the boards' select), unread tint, Mark all as read, toggles, **Security** included (owner, 2026-12-19; not on the boards: same chip and toggle row as the others); the open list gets new notifications live (Pusher `notification.created`), and the 2B toast opens this page.

**Done when:** turning a category off stops new notifications of that kind; a new one appears in the open list without a refresh.

---

## Task 8K: Become a partner

Branch `feat/8k-account-partner` · PR `Become a partner page`

Boards: `AccountRequests`, `AccountSellerForm`, `MobileAccountRequests`, `MobileAccountSellerForm`

> **Name (owner, 2026-12-19):** this page is called **Become a partner**, not "Requests": page title, sidebar item, phone account row, breadcrumb and browser title, in all 4 locales; route `/account/partner`. The boards still say "Requests"; the PRD wins on text. In the code, the API and the admin panel it is still a **Request** (GLOSSARY).

- [x] **8K.1** `server`: Request model (§3.14): seller request with the store form (slug from the name, logo), admin request (confirm), cancel, request again after a rejection; live state over Pusher.
- [x] **8K.2** `client`: The two request cards with their live state box (pending / approved with "Open seller panel" / rejected with reason and "Request again"), the seller form dialog (full screen on phones); after approval the new panel appears in the menu without a reload.

- [x] Sellers see a **Your store** card (status, link, seller panel) and can ask to close their store (`close_store` request, cancel while pending, rejection reason shown); admins decide in 10I.3, auto-process in 11C (owner, 2026-12-22).

**Done when:** a buyer sends a seller request and sees it waiting (admins decide in 10I).

---

## Task 8L: Profile and security

Branch `feat/8l-account-profile` · PR `Profile, email, password and connected accounts`

Boards: `AccountProfile`, `MobileAccountProfile`, `AuthEmailChanged`, `MobileAuthEmailChanged`, `EmailConfirmChange`

- [x] **8L.1** `server`: Profile update, avatar upload (`POST /uploads/images`, the `ImageUpload` rules), email change with the **confirm email** (§4.19), password change, Google / Telegram connect, sessions. Each sends its `security` notification (§4.19): password changed, email changed, Google or Telegram connected or disconnected.
- [x] **8L.2** `client`: Profile, Email row → change + the **Email changed** page, Password dialog, Connected accounts cards; shared `ImageUpload` component.
- [x] `client`: Signed-in devices: this device always first, then the ones active now, then the rest by last seen (owner, 2026-12-25); rows glide to their new place and the status line ("Active now", "Last active …") slides when it changes.
- [ ] Add the optional **logo** to the seller request (found in 8K): `logo` in the `POST /requests` seller payload (an uploaded image URL only) and the `ImageUpload` zone at the end of the 8K seller form (boards `AccountSellerForm`, `MobileAccountSellerForm`).

**Done when:** an email change completes through the console email and the confirm page.
