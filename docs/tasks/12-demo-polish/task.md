# Phase 12: Demo data and polish

> **Goal:** the demo feels alive from the first visit, every language reads naturally, and every page passes the design, motion and accessibility checks.
> **PRD:** §18.3, §4.20, §14.1, §14.4, §18.2.

---

## Task 12A: Full demo activity

Branch `feat/12a-demo-activity` · PR `Full demo activity`

- [ ] **12A.1** `seed`: Through the real services: orders in every status, ledger, wallets, reviews and Q&A in every approval state, lists, visits, notifications, codes, requests, withdrawals.
- [ ] **12A.2** `docs`: README demo logins and a 5-minute demo tour.

**Done when:** every page of every panel has data after `pnpm db:seed:demo`; two runs are identical.

---

## Task 12B: Translations pass

Branch `feat/12b-translations` · PR `Translations pass`

- [ ] **12B.1** `client`: Review all 4 message files: Persian in the friendly tone (§4.20), Arabic and Kurdish natural; emails and toasts too.
- [ ] **12B.2** `client`: RTL check of every page (mirrors, directional icons, numbers, dates).

**Done when:** `pnpm i18n:check` passes and a native-reader pass finds no stiff or literal Persian.

---

## Task 12C: Design, motion and accessibility pass

Branch `feat/12c-polish` · PR `Design, motion and a11y pass`

- [ ] **12C.1** `client`: Every page against its boards at 1440 and 390, at 3× zoom for alignment and lines.
- [ ] **12C.2** `client`: Motion: nothing jumps, every number animates, overlays animate out; reduced motion respected.
- [ ] **12C.3** `client`: Keyboard and screen reader pass, Playwright smoke tests (§18.2), Lighthouse on home, list and product.

**Done when:** the checklist is clean and the smoke tests pass.

---

## Task 12D: Digikala catalog as the demo seed

Branch `feat/12d-digikala-seed` · PR `Replace the demo catalog with Digikala's categories and products`

Owner request, 2026-12-19. **Seed data only: no change to logic, models, API or UI.** Everything comes from **digikala.com** (categories, products, specs, prices, photos); brand sites don't need checking. Do it before 12A if both are open, so the activity is built on the new products.

Top categories, in this order:

|  #  | Persian (as on Digikala) | English                  |
| :-: | ------------------------ | ------------------------ |
|  1  | موبایل                   | Mobile                   |
|  2  | لپ تاپ                   | Laptop                   |
|  3  | کالای دیجیتال            | Digital goods            |
|  4  | لوازم خانگی برقی         | Electric home appliances |
|  5  | خانه و آشپزخانه          | Home & kitchen           |
|  6  | آرایشی بهداشتی           | Beauty & personal care   |
|  7  | مد و پوشاک               | Fashion & clothing       |
|  8  | طلا و نقره               | Gold & silver            |

- [ ] **12D.1** `seed`: The category tree: the 8 top categories above with Digikala's subcategories, names in all 4 locales, icons (add missing ones to the client's `CategoryIcon` list) and each category's attributes (§3.3).
- [ ] **12D.2** `seed`: Brands and products exported from Digikala, about as many as today (313) and spread over every leaf category: title, brand, variants, specs, and prices converted to the seed's currency; translations as §18.3 asks.
- [ ] **12D.3** `seed`: Photos from the Digikala product pages, under today's rules (§14.8, §18.3): two per product (`<slug>.webp` cover, `<slug>--2.webp` second view or close-up), 1000×1000 WebP, clean transparent cut-out, high quality. Made with the same image tool as the current ones (`~/vendora-img-work`, on the owner's machine), every cut-out checked by eye; sources in `server/seed/images/LICENSES.md`.

  > **Note (owner, 2026-12-22): every color has its own photo.** This applies to all products with a color axis, on top of the two photos above: an iPhone sold in black and green needs a black photo and a green one. Each variant's `image` (PRD §3, a product image index) points to its color's photo, so the cart and orders show the color the buyer chose. The cart and checkout already read it; the demo orders (`server/seed/data/orders.ts`) still take the cover and must use the variant's photo.

- [ ] **12D.4** `seed`: Everything that points at the old catalog: offers, price history, sales, stores, banners, community data, visits. Remove the old products and their images.
- [ ] **12D.5** `docs`: Update the seed checks and the tests that name old products or counts, PRD §18.3 and §19.3 q3 (photo source), and the README.

**Done when:** `pnpm db:seed:demo` runs twice with identical results; home, category lists, search and product pages show only Digikala products, with no missing or badly cut photo; both apps' checks pass.
