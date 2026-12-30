# Phase 12: Demo data and polish

> **Goal:** the demo runs on Digikala's catalog.
> **PRD:** §18.3, §14.

> **Note (owner, 2026-12-24): phase compacted to one task.** (12B, Skullet skeletons, was tried and not approved, 2026-12-25.) The demo activity seed, the translations pass and the design, motion and accessibility pass (§4.20, §14.1, §14.4, §18.2) are planned after 12A lands, on the new products.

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

- [x] `seed`: One photo per color, nothing more (owner, 2026-12-25): the 310 second views are gone (some showed another colorway, the Stanley Quencher's a mint one under green); a product needs 1–30 photos.

**Done when:** `pnpm db:seed:demo` runs twice with identical results; home, category lists, search and product pages show only the new catalog, with no missing or badly cut photo and each color showing its own; both apps' checks pass.

---

## Task 12C: US units in English

Branch `feat/12c-us-units` · PR `Show spec amounts in US units on English pages`

Owner request, 2026-12-30 (ideas 59 and 60). The calendar part needs nothing new: fa already shows Solar Hijri dates and ar/ckb Gregorian, all with Persian digits (§13.3).

- [x] **12C.1** `client`: English converts stored metric amounts to US units (kg → lb, ml → fl oz, m → ft), with no toggle, on the spec tiles, spec table, compare, filter ranges, chips and option labels; typed filter values go back to stored units in the URL (§13.3).
- [x] **12C.2** `docs`: PRD §13.3.

**Done when:** an English product page, compare page and product list show lb, fl oz and ft, and filtering by weight in lb finds the right products; fa/ar/ckb still show metric amounts.

---

## Task 12D: Real brand logos

Branch `feat/12d-brand-logos` · PR `Show the brands' real logos on the home page and brand pages`

Owner request, 2026-12-30: replaces "names only, no logos" (§12.1, §12.13, §18.3).

- [x] **12D.1** `seed`: The 22 brands' real logos (Simple Icons or the brand's own site), one ink color on a 512×512 transparent square, sized to equal weight (`brand-<slug>.webp`, sources in `server/seed/images/LICENSES.md`); `Brand.logo` set, the reset uploads them.
- [x] **12D.2** `server`: `logo` on the home page's `brands`, `GET /brands` and `GET /brands/:slug` (§7, additive).
- [x] **12D.3** `client`: The home "Featured brands" row shows the logos (the name without one); the brand page header, Top brands cards and A–Z rows show a 2:1 logo tile (`BrandLogo`), with skeletons to match.
- [x] **12D.4** `docs`: PRD §7, §12.1, §12.13, §18.3.
- [x] **12D.6** `seed` `client`: Each logo file as wide as its logo, so the home row spaces them evenly (each as wide as its logo, one gap), and tiles 1.6:1 with the logo fitted inside, the admin list included (owner, 2026-12-30). New file names (`brand-logo-<slug>`), since storage and browsers keep a file under its name.
- [x] **12D.7** `server` `client`: Owner, 2026-12-30: the brands index shows no logos; the brand page's logo moves out of its header into the phone top bar, in place of the name, without changing its height, and desktop shows no logo; Top brands cards show the brand's 3 best-selling products' photos instead of icons (`topImages` on `GET /brands`); the phone home row starts at the page edge like the other rows, with one 40px gap, and cuts a logo at the screen edge so it reads as a slider.
- [ ] **12D.5** `ops`: Production: upload the 22 logos and set each brand's `logo` in place (prod seed note), after the merge with the owner's go. Done for the first files on 2026-12-30; again for `brand-logo-<slug>` after 12D.6, deleting the old `brand-<slug>` files.

**Done when:** the home row, the brands index and every brand page show the brand's logo on desktop and phone, in English and Persian; a brand without a logo still shows its name or initials.
