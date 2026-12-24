# Phase 12: Demo data and polish

> **Goal:** the demo runs on Digikala's catalog and every loading state uses Skullet.
> **PRD:** §18.3, §14.

> **Note (owner, 2026-12-24): phase compacted to two tasks.** The demo activity seed, the translations pass and the design, motion and accessibility pass (§4.20, §14.1, §14.4, §18.2) are planned after 12A lands, on the new products.

---

## Task 12A: The 8-category demo catalog with a photo per color

Branch `feat/12a-catalog-seed` · PR `Rebuild the demo catalog on 8 top categories with a photo per color`

Owner request, 2026-12-19. **Seed data only: no change to logic, models, API or UI.** Everything comes from **digikala.com** (categories, products, specs, prices, photos); brand sites don't need checking.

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

- [x] **12A.1** `seed`: The category tree: the 8 top categories above with our own subcategories (31 leaves), names in all 4 locales, icons (add missing ones to the client's `CategoryIcon` list) and each category's attributes (§3.3).
- [x] **12A.2** `seed`: Brands and products from the brands' own sites (see the 2026-12-24 note), about as many as before (310 against 313) and spread over every leaf category: title, brand, variants, specs, and prices converted to the seed's currency; translations as §18.3 asks.
- [x] **12A.3** `seed`: Photos from the brands' product pages, under today's rules (§14.8, §18.3): two per product (`<slug>.webp` cover, `<slug>--2.webp` second view or close-up), 1000×1000 WebP, clean transparent cut-out, high quality. Made with the same image tool as the current ones (`~/vendora-img-work`, on the owner's machine), every cut-out checked by eye; sources in `server/seed/images/LICENSES.md`.

  > **Note (owner, 2026-12-22): every color has its own photo.** This applies to all products with a color axis, on top of the two photos above: an iPhone sold in black and green needs a black photo and a green one. Each variant's `image` (PRD §3, a product image index) points to its color's photo, so the cart and orders show the color the buyer chose. The cart and checkout already read it; the demo orders (`server/seed/data/orders.ts`) still take the cover and must use the variant's photo.

- [x] **12A.4** `seed`: Everything that points at the old catalog: offers, price history, sales, stores, banners, community data, visits. Remove the old products and their images.
- [x] **12A.5** `docs`: Update the seed checks and the tests that name old products or counts, PRD §18.3 and §19.3 q3 (photo source), and the README.

  > **Note (owner, 2026-12-24): source changed back to brand sites.** digikala.com refuses this machine (API 403/404), so products and photos come from the brands' own sites as before. Keep the 8 top categories above (the current tree's style, our own subcategories); drop books, toys and sports; keep the current products that fit and add new ones (laptops, laptop accessories, gold & silver) to reach about the same count. A product's colors are the real colors its brand sells with a photo, so some products end up with one color.

- [x] **12A.6** `server` `client`: **A photo per color in the panels** (owner, 2026-12-24). Color is the only variant axis that changes the look, so it is the only one that needs its own photo. The seller's new-product wizard asks for a photo for every color its variants use (`POST /seller/products` takes `colorImages`), Add variant asks for one when it brings a new color (`image`), and the admin's product edit can replace or add a color's photo (`PATCH /admin/products/:id` takes `colorImages`). The server sets each variant's `image` from it. PRD §4.1, §4.2, §7.

**Done when:** `pnpm db:seed:demo` runs twice with identical results; home, category lists, search and product pages show only the new catalog, with no missing or badly cut photo and each color showing its own; both apps' checks pass.

---

## Task 12B: Skullet skeletons

Branch `feat/12b-skullet` · PR `Replace every skeleton with Skullet`

Owner request, 2026-12-24. **Client only, loading states only: no change to data, API or layout of loaded content.** Replace every hand-made skeleton in the app with [Skullet](https://skullet.lochie.me/) (`skullet`, `skullet/react`), which measures the real content and draws a matching skeleton.

- [ ] **12B.1** `client`: Add `skullet`; set up `SkulletProvider` (theme from the design tokens, light and dark, CSP nonce) and its styles. Every skeleton uses the **sweep** effect, set once in the provider, never per component.
- [ ] **12B.2** `client`: Replace every existing skeleton (storefront, user, seller and admin panels; desktop and phone) with `Skeleton` / `SkeletonSuspense` and a sample for each; delete the old skeleton components once unused.
- [ ] **12B.3** `client`: Check reduced motion, RTL, and that loaded content doesn't jump when the skeleton goes away.

> **Note (owner, 2026-12-24): this is a trial.** Open the PR and send the owner the preview to judge. If the owner approves it, the PR is merged as usual. If the owner doesn't approve it, cancel the task: close the PR without merging, delete the branch, and leave `main` exactly as before (old skeletons kept, no `skullet` dependency); mark 12B here as cancelled.

**Done when:** no hand-made skeleton is left, every loading state uses Skullet, the client's checks pass, and the owner has approved (or the task is cancelled and reverted as in the note).
