# Phase 04: Product lists and search

> **Goal:** every page that lists products, plus search, works like the approved boards: filters, sort, infinite scroll, suggestions.
> **PRD:** §4.17, §4.18, §12.3, §12.11, §12.13, §12.14.

---

## Task 4A: Product list page

Branch `feat/4a-product-list` · PR `Product list with sort and infinite scroll`

Boards: `Products`, `MobileProducts`

- [x] **4A.1** `server`: `GET /products?category&brand&q&sort&cursor` (24 per page, the §4.17 sorts, cursor paging).
- [x] **4A.2** `client`: `/products`: breadcrumbs, title + count, sort pills (desktop) and sort sheet (phone), grid, infinite scroll with skeleton rows, animated result changes.

**Done when:** sorting and scrolling work on desktop and phone; results animate, nothing jumps.

---

## Task 4B: Filters

Branch `feat/4b-filters` · PR `Filters and facets`

Boards: `Products`, `ProductsClothing`, `MobileProductsFilters`

- [x] **4B.1** `server`: Facets from the deepest shared category (counts per option), every §4.17 attribute type, price range, in stock, on sale.
- [x] **4B.2** `client`: Desktop filter sidebar and phone full-screen filter sheet (same section markup), category drill-down, active chips (soft grey), clear all; state in the URL (`nuqs`).
- [x] **4B.3** `client`: The chosen category is an active chip too: removable, and cleared by "Clear all" (owner, 2026-12-19).
- [x] **4B.4** `client`: Progress bar (NProgress) for every wait without a skeleton or spinner: first visit, navigations, filters and sort, sign out, mark all read (owner, 2026-12-19).
- [x] **4B.5** `client`: Category clicks in the filters no longer stutter: no opacity animations, less to draw, a category loads when pointed at (owner, 2026-12-19).

**Done when:** filters for phones and for clothes match their boards; the URL restores them.

---

## Task 4C: Search

Branch `feat/4c-search` · PR `Suggestions and results`

Boards: `HeaderSearch`, `HeaderSearchNone`, `MobileHomeSearch`, `MobileHomeSearchNone`

- [x] **4C.1** `server`: `GET /search/suggest?q` (products, categories, brands), `SearchTerm` counts + trending, the §4.18 matching (letter variants, digits).
- [x] **4C.2** `client`: (also the search button in the phone bar of `/products`, board `MobileProducts`) Desktop field → panel morph with recent + trending, suggestions while typing (bold match, keyboard), no-match state; phone full-screen search; Enter → `/products?q=`.
- [x] **4C.3** `client`: **Voice search** (owner, 2026-12-19; PRD §4.18 "Voice search"): a microphone button in the desktop search field and the phone search screen. It listens in the site's current language and says so ("Speak in English"), shows the words as they are heard, then opens the results. All texts in the 4 locales. No board shows it yet: match the search boards and show the owner a screenshot.
- [x] **4C.4** `client`: Filler words ("I want", «می‌خوام») are dropped from what was heard before searching, per locale, with a test: §4.18 needs every word to match, so a whole sentence would find nothing.
- [x] **4C.5** `server` + `client`: Kurdish voice (owner, 2026-12-20): no browser is known to recognize `ckb-IQ`, so the browser records and Gemini writes it down (`POST /search/voice`). Tried with recorded Sorani sentences, also end to end in Chromium; not yet with a real microphone.
- [x] **4C.6** `client`: The mega menu closes faster and rolls up completely, and closes when the mouse rests anywhere outside it, the rest of the header too (owner, 2026-12-19).
- [x] **4C.7** `client`: Search box polish (owner, 2026-12-20): one shape that opens and closes smoothly on desktop and phone, more room around and inside, the same placeholder, skeletons while loading, never disabled on load.

**Done when:** "sony" and a no-match query look like their boards on desktop and phone; Persian queries match; saying a product name in English, Persian and Arabic opens its results, and refusing the microphone shows a short message.

---

## Task 4D: Category and brand pages

Branch `feat/4d-category-brand` · PR `Category and brand pages`

Boards: `Brands`, `BrandPage`, `MobileBrands`, `MobileBrandPage`, `MobileCategories`

- [x] **4D.1** `server`: Brand index (live brands only, letters with brands), brand page data.
- [x] **4D.2** `client`: `/categories/[slug]` and `/brands/[slug]` on the 4A/4B list, `/brands` index with the A–Z bar.
- [x] **4D.3** Voice search (owner, 2026-12-20): hold to talk with live words, a line that always says what is going on, a microphone that moves with the voice, matching by sound against the catalog (Gemini when words are left over), in every search field.
- [x] **4D.4** `client` (owner, 2026-12-20): the phone tab bar fits every page, and back arrows lead to the page the visitor came from.

**Done when:** links from the mega menu, Categories tab and brand strips open the right lists.

---

## Task 4E: Flash deals

Branch `feat/4e-deals` · PR `Flash deals page`

Boards: `Deals`, `MobileDeals`

- [ ] **4E.1** `server`: Deals query (active sales, ending first).
- [ ] **4E.2** `client`: `/deals` with the flat hero band, countdowns and the list.

**Done when:** `/deals` matches its boards; ended deals drop out live.
