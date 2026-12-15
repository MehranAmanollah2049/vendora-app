# Phase 04: Product lists and search

> **Goal:** every page that lists products, plus search, works like the approved boards: filters, sort, infinite scroll, suggestions.
> **PRD:** §4.17, §4.18, §12.3, §12.11, §12.13, §12.14.

---

## Task 4A: Product list page

Branch `feat/4a-product-list` · PR `feat(list): product list with sort and infinite scroll`

Boards: `Products`, `MobileProducts`

- [ ] **4A.1** `server`: `GET /products?category&brand&q&sort&cursor` (24 per page, the §4.17 sorts, cursor paging).
- [ ] **4A.2** `client`: `/products`: breadcrumbs, title + count, sort pills (desktop) and sort sheet (phone), grid, infinite scroll with skeleton rows, animated result changes.

**Done when:** sorting and scrolling work on desktop and phone; results animate, nothing jumps.

---

## Task 4B: Filters

Branch `feat/4b-filters` · PR `feat(list): filters and facets`

Boards: `Products`, `ProductsClothing`, `MobileProductsFilters`

- [ ] **4B.1** `server`: Facets from the deepest shared category (counts per option), every §4.17 attribute type, price range, in stock, on sale.
- [ ] **4B.2** `client`: Desktop filter sidebar and phone full-screen filter sheet (same section markup), category drill-down, active chips (soft grey), clear all; state in the URL (`nuqs`).

**Done when:** filters for phones and for clothes match their boards; the URL restores them.

---

## Task 4C: Search

Branch `feat/4c-search` · PR `feat(search): suggestions and results`

Boards: `HeaderSearch`, `HeaderSearchNone`, `MobileHomeSearch`, `MobileHomeSearchNone`

- [ ] **4C.1** `server`: `GET /search/suggest?q` (products, categories, brands), `SearchTerm` counts + trending, the §4.18 matching (letter variants, digits).
- [ ] **4C.2** `client`: Desktop field → panel morph with recent + trending, suggestions while typing (bold match, first row active, keyboard), no-match state; phone full-screen search; Enter → `/products?q=`.

**Done when:** "sony" and a no-match query look like their boards on desktop and phone; Persian queries match.

---

## Task 4D: Category and brand pages

Branch `feat/4d-category-brand` · PR `feat(list): category and brand pages`

Boards: `Brands`, `BrandPage`, `MobileBrands`, `MobileBrandPage`, `MobileCategories`

- [ ] **4D.1** `server`: Brand index (live brands only, letters with brands), brand page data.
- [ ] **4D.2** `client`: `/categories/[slug]` and `/brands/[slug]` on the 4A/4B list, `/brands` index with the A–Z bar.

**Done when:** links from the mega menu, Categories tab and brand strips open the right lists.

---

## Task 4E: Flash deals

Branch `feat/4e-deals` · PR `feat(deals): flash deals page`

Boards: `Deals`, `MobileDeals`

- [ ] **4E.1** `server`: Deals query (active sales, ending first).
- [ ] **4E.2** `client`: `/deals` with the flat hero band, countdowns and the list.

**Done when:** `/deals` matches its boards; ended deals drop out live.
