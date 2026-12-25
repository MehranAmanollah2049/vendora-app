# Phase 02: Storefront shell

> **Goal:** every storefront page sits in the approved frame: the desktop header with all its popovers, the phone top bar and tab bar, the footer, live notifications, and the not-found / error pages.
> **PRD:** §12.1, §14.4, §4.19, §4.20, §4.22, §8.1, §12.14, §12.15.

---

## Task 2A: Header, phone bars, footer and language

Branch `feat/2a-shell` · PR `Header, phone bars, footer and language`

Boards: `Header`, `HeaderGuest`, `HeaderLanguage`, `Main` (header + footer), `MobileHome` (top bar + tab bar), `MobileHomeLanguage`, `MobileAccountGuest`

- [x] **2A.1** `client`: Desktop header rows 1 and 2, signed-in (account menu) and signed-out (black **Sign in** button, no bell) states; RTL mirror.
- [x] **2A.2** `client`: Language switcher: flag + code button, plain flag list popover (desktop) and bottom sheet (phone), switches locale and direction; real flag images in `client/public/flags/` (§4.20). The list, sheet and flags are done (1C, `components/language-button.tsx`); left: the header's flag + code button.
- [x] **2A.3** `server`: `PATCH /me { locale }` saves the choice when signed in.
- [x] **2A.4** `client`: Phone top bar and floating glass tab bar (Home, Categories, Cart, Products, Account; Account tab signed out shows the guest card), footer desktop + phone accordions.
- [ ] **2A.5** `owner`: Send the LinkedIn and Telegram profile links; they go in `client/config/site.ts` (the footer shows only GitHub until then).

**Done when:** the header matches `Header` / `HeaderGuest` in en and fa; switching language keeps the page and saves to the profile.

---

## Task 2B: Live notifications and the bell

Branch `feat/2b-notifications-core` · PR `Realtime core and bell popover`

Boards: `HeaderNotifications`, `HeaderNotificationsEmpty`, `Toasts`

- [x] **2B.1** `owner`: Pusher app keys: done in 0H; set `REALTIME_DRIVER=pusher`.
- [x] **2B.2** `server`: Notification model + `notify()` service (respects category toggles), list / read / read-all endpoints, Pusher auth + driver, user channel events.
- [x] **2B.3** `client`: `modules/realtime` (`useChannel`, invalidate-only map), bell with unread dot, popover (latest 5, Mark all as read, gear → settings, See all, empty state), new ones arrive live with a toast whose **View** action opens the notifications page (§4.19, §14.9).
- [x] **2B.4** `server` + `client`: **Security** category (owner, 2026-12-19): a new sign-in and a password reset notify now; its toggle is in 8J, the profile events in 8L, role changes in 10J.

**Done when:** a notification created in the server shows up live in the bell with a toast, with no refresh, and **View** opens the notifications page.

---

## Task 2C: Deliver to (address picker)

Branch `feat/2c-deliver-to` · PR `Deliver-to address picker`

Boards: `HeaderAddress`, `HeaderAddressGuest`, `MobileHomeAddress`, `MobileHomeAddressGuest`

- [x] **2C.1** `server`: Address model and `GET /addresses` (default first), seeded addresses; `GET /geo/cities`, the city list for guests.
- [x] **2C.2** `client`: Header dialog and phone sheet: signed-in radio rows + "Add address" (opens the 8H form later; until then links to it), guest city search + list + sign-in link; the chosen city shows in "Deliver to".

**Done when:** both states match the boards; the chosen place survives a reload.

---

## Task 2D: Mega menu and phone Categories tab

Branch `feat/2d-categories-nav` · PR `Mega menu and categories tab`

Boards: `HeaderMegaMenu`, `MobileCategories`

- [x] **2D.1** `server`: `GET /categories` (tree, localized, cached).
- [x] **2D.2** `client`: Desktop mega menu from "Categories" (top-level list, subcategory columns, that category's brands, "All products in X") and the phone Categories tab, all linking to category and brand pages (built in 4D).

**Done when:** every seeded category is reachable from both menus.

---

## Task 2E: Not found and error pages

Branch `feat/2e-not-found-error` · PR `Not found and error pages`

Boards: `NotFound`, `ServerError`, `MobileNotFound`, `MobileServerError`

- [x] **2E.1** `client`: `not-found.tsx` and `error.tsx` (centered, "Try again" with `retry()`, copyable reference).
- [x] **2E.2** `client`: the header's and phone bar's menu buttons look disabled until the page is ready to answer them (owner, 2026-12-19).

**Done when:** an unknown URL and a thrown error show the approved pages in all locales.

---

## Task 2F: Desktop categories page

Branch `feat/2f-desktop-categories` · PR `Desktop categories page`

Board: `Categories` (owner request, approved 2026-12-19)

- [x] **2F.1** `server`: `image` on every category of `GET /categories`.
- [x] **2F.2** `client`: `/categories` from 768px up: all categories on one page with a sticky list, instead of going to `/products`; the home page's Shop by category "See all" opens it.

**Done when:** every seeded category is reachable from the page at 768px and up, in all locales.
