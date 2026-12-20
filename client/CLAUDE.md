@AGENTS.md

# Client: Next.js app

Next.js App Router (no `src/`), React, TypeScript (strict), Tailwind 4, shadcn/ui, TanStack Query, react-hook-form + Zod, `nuqs`, **next-intl**, `pusher-js`, Leaflet. The path alias is `~/*`.

All data comes from the server's API. Its contract is `docs/PRD.md` §7; page specs are PRD §12; design rules PRD §14.

## Layers

`app → views → widgets → modules → components → ui → lib`. A layer imports only from layers to its right.

| Folder               | Contains                                                                                           |
| -------------------- | -------------------------------------------------------------------------------------------------- |
| `app/[locale]/`      | Route files that render a view, and layouts (`(store)`, `(auth)`, `account`, `seller`, `admin`)    |
| `views/`             | One per page: composes widgets, owns the page layout and its guard                                 |
| `widgets/`           | Large self-contained blocks (header, mega menu, search box, filters panel, buy box, panel sidebar) |
| `modules/<feature>/` | `api.ts`, `queries.ts` (query-key factory + hooks), `schemas.ts`, `types.ts`, `components/`        |
| `components/`        | Shared app components with no feature knowledge                                                    |
| `ui/`                | shadcn primitives only, added with the shadcn CLI, then restyled                                   |
| `lib/`               | API client, query client, money/number/date helpers, `cn`                                          |

## Data

- Every request goes through `lib/api-client.ts` to same-origin `/api/v1`: CSRF, the envelope, typed `ApiError`s, single-flight refresh, and `Accept-Language` from the current locale.
- Types in `modules/*/types.ts` are written from PRD §7; every import stays inside `client/`. Ignore unknown response fields.
- TanStack Query: one key factory per module; catalog keys include the locale. Invalidate after mutations.
- Storefront pages (home, lists, product, store) render on the server and hydrate the query cache; panels are client-rendered (PRD §13.1).
- **Realtime**: Pusher events only **invalidate** query keys through the map in `modules/realtime` (PRD §8.1). Never write payload data into the cache.
- Forms: RHF + Zod; map server `422` field errors with `setError`. Localized fields use `components/l10n-field` (English input + "Translate all" + locale tabs, PRD §4.20).
- Money: the API speaks integer cents (USD). Convert at the input and display with `Intl` in the current locale.
- Filters, sort, pagination, tabs and the search query live in the URL via `nuqs`.

## Auth and permissions

- Auth tokens live in httpOnly cookies JS can't read. The client only echoes the `csrf_token` cookie in `X-CSRF-Token`. Ported from `~/inventory-app/client/modules/auth`.
- The current user comes from `useMe()` (`role`, `storeId`). `/seller` needs a store, `/admin` needs `role: admin`. The server enforces everything; UI gating is UX only.
- `proxy.ts` = next-intl locale routing + optimistic auth redirects only.

## i18n and RTL

- Locales `en` (default, no prefix), `fa`, `ar`, `ckb`; fa/ar/ckb are RTL. Every user-visible string goes in `messages/*.json`, **all four files in the same change**, short and same meaning. `pnpm i18n:check` fails on a missing key.
- **Translations are as short as they can be** while saying the same thing (owner rule, PRD §4.20): pick the shortest natural wording in every locale, never a longer paraphrase of the English. `ckb` is **Central Kurdish (Sorani) as written in the Kurdistan Region of Iraq** (کوردیی هەرێمی کوردستانی عێراق): Arabic script, its vocabulary and spelling, never Kurmanji, Latin script or Iranian Kurdish usage.
- **Persian (`fa`) uses a friendly tone** (owner rule, PRD §4.20): warm, everyday Persian a person would say, never stiff, bureaucratic or word-for-word from English. Respectful "شما", no slang. Example: «سبد خریدت خالیه» is too casual, «سبد خرید شما خالی است» is too stiff; write «سبد خریدتان هنوز خالی است». Same for emails, notifications and toasts.
- Use logical Tailwind classes only (`ms-`, `pe-`, `start-`, `end-`, `text-start`); never `ml-`/`mr-`/`left-`/`right-` for layout. Flip directional icons in RTL.
- Numbers, prices and dates through the `lib` helpers (locale digits, Persian in every RTL locale; Solar Hijri dates in fa). Inputs accept any digit set. Never print a raw number or a number inside a string literal (`"256 GB"`): format it (`formatNumber(256, locale)` + unit). Translations come from `useT` (`~/i18n/use-t`) or `getT` (`~/i18n/get-t`), never raw `useTranslations`/`getTranslations` (lint-enforced): next-intl prints `{count}` and plural `#` in ASCII or Arabic-Indic digits, and the wrappers make every digit Persian in RTL.
- Fonts: Geist for LTR text and Bricolage Grotesque for bold titles (`--font-display`: headings, dialog titles, the "Categories" label); In RTL, Yekan Bakh for text and every number (Persian digits ۰–۹ in fa, ar and ckb; prices use the Yekan Bold file as the 400 face) and Rokh Bold (as the 400 face) for titles, **Regular only: never use font weight on Persian, Arabic or Kurdish text** (owner rule; globals.css forces 400 under `[dir="rtl"]`, and on English pages for any element with that `lang`, so always set `lang` on such a name, so use size and color for hierarchy; `<s>`/`<del>` draw a centered line; no tabular digits in RTL except timers). Price numbers only (prices, old prices, discount pill) use Plus Jakarta Sans (`--font-price`, tabular, 800 for the current price); other numbers stay Geist.

## UI

- **Build screens from the design canvas** (PRD §12.0): read the page's boards (`project/<Name>.dc.html`, desktop + `Mobile…` + `…Empty`) before coding and match layout, sizes, copy, states and motion. They are prototypes: rebuild them with our components, never paste their markup, class names or demo data.
- Follow PRD §14: **serious, clean, modern** (not playful): brand colors red + black: **primary action buttons are black** (`#0F1012`), red is the sparing accent (pills, badges, active states, links), neutral white/grey surfaces, hairline borders, 10–12px radius, no decorative gradients or shadows. Restyled shadcn (it must not look like stock shadcn), tokens only (no raw colors).
- Page background is white; grey is only a fill (inputs, spec tiles, image areas). Lists load the next page automatically on scroll (`useInfiniteQuery` + an `IntersectionObserver` sentinel), never a "Load more" button.
- Product cards follow PRD §14.5 exactly and look the same for every product: transparent photo (PRD §14.8) shown on white, with color dots and a plain heart icon, 2-line title, score + brand badge line (`★ 4.6 (3.4k)` · brand pill), then a bottom block: one tight left-aligned price group (discount pill (`25%`, no minus sign) next to the old price, the price under it in Plus Jakarta Sans) and the quantity on the right ("N in stock", red "Only N left" at ≤ 3). Hover is only the card frame turning red on all 4 sides over the shared hairline plus a soft red glow shadow (no double borders, no image scale or lift). Use the one `ProductCard` component everywhere.
- Same-row cards and tiles are always the same height (PRD §14.6): stretch the grid, flex-column cards, bottom part `mt-auto`, fixed line clamps, reserved empty lines.
- Icons: only Hugeicons free "stroke rounded" (`@hugeicons/react` + `@hugeicons/core-free-icons`), stroke 1.75, through one `Icon` wrapper (PRD §14.1). No other icon set, no hand-drawn SVGs, no emoji. Only exception: the Google and Telegram sign-in buttons and sign-in notifications use the real brand logos (PRD §12.9, §4.19).
- Use the `Button` variants of PRD §14.6 (primary, secondary, ghost, chip `›`, option, icon); never a one-off button style. A link styled as a button or pill never underlines on hover (its hover is a fill change).
- Panel page actions (Save changes, Publish…) sit at the top in the title row on desktop; never a floating or sticky save bar at the bottom of a desktop page (PRD §14.6).
- Icons inside badges are real Hugeicons, never CSS-drawn shapes; every check mark in the app is the same **Tick02** (rounded stroke), including compare's Best badge. Hero bands are flat color: no decorative circles or gradients (flash deals, PRD §12.11).
- Compare (PRD §12.12): desktop is one framed table (16px radius) with continuous column lines; phones use soft grey value tiles on the product strip's 8px grid, never table borders (the owner rejected borders twice). Markers like "Best" go on a tile's corner and never change its height; tile text is vertically centered. Never tell users about limits (no "up to 4" notes): hide the add control when full.
- Show only data we have: the brands index lists brands with live products only, and its A–Z bar shows only letters that have brands (PRD §12.13). Empty or greyed placeholders for things we don't sell read as a world directory.
- Vendora is a store like any other (PRD D26): every store setting a seller gets (e.g. Returns), the admin panel gets for Vendora too.
- Phone pages keep the product-page structure: white sections split by 8px `#F6F6F7` bands (PRD §12.4); when a design feels crowded, go back to that structure before adding rules or boxes.
- Not-found and error pages are centered (PRD §12.15); error pages offer "Try again" (Next's `retry()`) and a copyable reference. Both use `widgets/status-page`.
- **No silent waits** (owner, 2026-12-19, PRD §14.1): a wait without a skeleton or a spinner shows the NProgress bar of `lib/progress.ts`. Page loads and navigations (`Link`, `router.push`) do it by themselves; wrap a mutation whose button is only disabled in `withProgress(…)`, and call `startProgress()` in an effect while old results stay on screen (`isPlaceholderData`, see `views/products`). Never import `nprogress` elsewhere.
- **No opacity animations on content** (owner, 2026-12-19, PRD §14.1): no `fade-in`, no `opacity` in `initial`/`animate`/`exit`, no dimmed old results. They read as lag. Move size, position or scale, about 0.2s; `Glide` (`components/glide.tsx`) animates a box whose content changed. Don't draw what is hidden (long lists, tooltips that can't open).
- **Heavy lists don't block animations**: draw the first screen of cards at once and the rest from `useDeferredValue` with their space reserved (`ProductGrid`), and keep cards in `memo`. The React Compiler is on, so no `useMemo`/`useCallback` by hand; read sizes or animations in one batch before writing any.
- **Buttons that need JavaScript look disabled until React runs** (owner, 2026-12-19): menu, sheet and dialog buttons in the static header and bars take `disabled={!useHydrated()}` (`hooks/use-hydrated.ts`), with the normal disabled style. Links work without it. **Not the search box** (owner, 2026-12-20): it always looks ready, and `EarlyClicks` (`components/early-clicks.tsx`) repeats a press made before React ran.
- Store likes are social only (`StoreLike`, PRD §3.23): never add liked stores to the user's Lists/Favorites. Stores without a logo get a grey tile with ink initials, never a random color (PRD §12.10).
- Delete confirms use `<ResponsiveDialogFooter confirm>`: small buttons side by side at the end on desktop, full width on phones (PRD §14.7).
- Question, answer and review forms use the one `ResponsiveDialog` with the anatomy of PRD §14.7 (header + ×, scrolling body, footer with one full-width primary button, disabled until valid). Reviews, questions and answers all have like/dislike buttons.
- Keep pages uncluttered: few sections, each with one job and a clear title; whitespace between sections, not boxes inside boxes.
- Card hover frame and glow: wrap `:hover` in `@media (hover: hover)` and use `:has(:focus-visible)` for keyboard, never `:focus-within` (clicking the heart would keep the card lit).
- The home page, the product list page, the product page, the auth pages, the cart/checkout/result pages, the user panel, the seller panel, the admin panel, the stores pages, flash deals, compare, brands, the categories page and the 404/error pages are the **approved reference designs** (PRD §4.21, §12.3, §12.4, §12.9, §12.5, §12.6, §12.7, §12.8, §12.10–§12.15): reuse their patterns (filter sections, chips, sort pills, sheets, card strips) instead of inventing new ones.
- User panel (PRD §12.6): desktop sidebar + white panels; phone account home and Profile use the **iPhone-Settings style** (grey page, grouped white rounded cards inset 16px, black icon tiles, full-width dividers). Buyers never see "updates every Xs" notes on orders (PRD §4.13); the seller form has no store-link field, the slug comes from the store name (PRD §4.23).
- Icon buttons are never fully round, except the ones inside the search field (owner, 2026-12-19): 44px hit area with a 36px rounded-square (10px) hover and focus ring (PRD §14.1). Phone product grids sit inset 16px in a 12px-radius frame, never edge to edge (PRD §14.4).
- Style with component-specific class names and child selectors; never broad descendant rules like `.row span {…}` that also hit nested text wrappers.
- Text links never underline (no `hover:underline` anywhere). An inline link is red with a chevron icon that slides on hover and a color shift (PRD §14.5 "Text links"). Pills and cards hover with a fill.
- Cart and checkout (PRD §12.5): one step bar (Cart → Address → Shipping → Payment) on cart, checkout and result pages; line actions in a ⋯ menu, stepper under the image, price bottom end; the discount code lives on the payment step only; choices (addresses, payment methods) are radio cards in a radiogroup; phone checkout is a full-screen flow with a bottom bar (total + one button) and no tab bar; bottom panels render only when they have content.
- Phone text follows the PRD §14.4 type scale: whole pixels only, 12px is the smallest caption (10–11px only for count badges, tab/step labels and tiny pills), inputs 16px. Tailwind sizes, never arbitrary half-pixel values.
- Sliders, snap rows and photos are never selectable or draggable (owner, 2026-12-20): `select-none` on the slider's viewport (`snap-row` and `SliderSection` have it), and images have it globally.
- Selection must never shift layout: keep borders 1px and show the selected state with a `box-shadow` ring; render ticks/check icons always and fade them in, never mount them on select (PRD §12.4 color picker).
- Variant pickers (color, size, storage…) stay minimal: one line, value only, no prices or sublines. Add to cart turns into a quantity stepper in place; at qty 1 the minus is a trash icon (PRD §12.4).
- **Toasts** are shadcn `sonner`, restyled with `unstyled` + `classNames` (PRD §14.9): one `<Toaster>` (bottom-center, 3 visible, gap 10), Hugeicons outline icons via `icons`, behavior (stack, hover pause, swipe) left to Sonner. Never build a custom toast or call another toast library.
- Controls that share a filter row have exactly one height (segmented control = `sm` dropdown = search, 38px; 40px on phones).
- Tree/thread lines (the Q&A rail, PRD §12.4) are **one continuous line** that ends exactly where the last elbow starts; never draw them as per-row pieces (visible joints) or past the last elbow.
- Never hard-code the domain: UI links use `NEXT_PUBLIC_APP_URL` (PRD §13.3).
- Reviews, questions and answers go live only after admin approval (PRD §4.15.1): show the author's own pending post on top of its list with the In review pill; never show others' pending posts.
- **Check details at 3× zoom before calling UI done** (owner rule): alignment on one vertical center, even padding, line ends and joints, equal heights in a row. The owner notices 2px.
- Disabled options always get a shadcn `Tooltip` saying why (out of stock, limit reached, no matching products…). Use `aria-disabled` + a guarded handler on buttons, not `disabled`, so hover/focus still reach the tooltip (PRD §14.5).
- Product page: the seller is chosen in the buy box (sellers table rows are radio buttons); "Add to cart" lives only in the buy box / sticky bar (PRD §12.4).
- Loading states are skeletons shaped like the content (shadcn `Skeleton`), never "Loading…" text or a bare spinner (PRD §14.5). Where a spinner does belong (buttons, toasts) it is the one `ui/spinner.tsx`; a button with an icon passes it as `icon`, so the spinner replaces the icon and the label stays.
- Lessons from the product page (PRD §12.4): never change a control's size or border on select (use box-shadow rings, keep ticks mounted); compact controls (30px pills, 28px swatches, 44px CTAs); sticky helpers on long desktop pages (summary buy box, review summary); lists page from the server with `useInfiniteQuery` + detailed skeletons; every hover fill is inset evenly inside its container.
- Auth pages (PRD §12.9): build the desktop store panel **exactly** as specified (edge to edge, the tilted 3-column tile wall with the same 12 drawn tiles, prices, speeds and mask). Never swap it for real product photos or API data. Desktop auth never scrolls the page. On phones the primary button and the switch link sit in a bottom bar, which is a normal flex item (not positioned inside the form).
- Color discipline: red is for actions, prices, discounts and selected controls only. Passive state (active-filter chips, counts, tags) is soft grey with dark text; don't use bold or saturated fills for it.
- Product list filters (PRD §4.17): they work with no category selected (single-category drill-down tree first). Attribute sections come from the deepest category shared by the results, and every category has its own set (PRD §4.17 table: sizes for clothes, shoe sizes, RAM, age…); active-filter chips and count pills are soft grey (light fill, dark text), never bold colors or the primary red; and their UI follows the attribute type (select → chips such as sizes, multiselect → checkboxes, color → swatches, number → min/max with unit, boolean → switch). The same section markup serves the desktop sidebar and the phone full-screen sheet. Sort is pills on desktop and a bottom sheet with icons on phones.
- Breadcrumbs: Home icon (no text) first, chevron icons (mirrored in RTL) between items, last item `aria-current="page"` and not a link; hover is a fill, no underline (PRD §14.5).
- Pills, badges, chips and timer boxes are optically centered: fixed height, `inline-flex` centered, `line-height: 1`, `text-box: trim-both cap alphabetic` (PRD §14.5). The owner checks this closely.
- Only link to routes and show features that exist in the PRD: no placeholder pages (Terms, Help, FAQ, contact), no fake data in copy.
- The home page (desktop and phone) is the approved reference design (PRD §4.21, §12.1, §14): match its spacing, title rows, sliders, card strips and hover rules on every new page.
- Every data view has a loading skeleton shaped like the real layout, an empty state and an error state with retry.
- **Phone content stays small** (owner rule, 2026-12-19): follow the phone type scale (PRD §14.4) on every phone screen, sheet and menu. List, menu and settings rows are 14px text in 44px rows (settings rows 50px), sheet and card titles 15px; 16px is only for inputs and primary buttons. Check each phone screen at 390px before finishing.
- **Skeleton → data is always animated** (owner rule, 2026-12-19): never swap one for the other with a bare `isPending ? <Skeleton/> : <Data/>`. Wrap both in `<Swap id={isPending ? "loading" : "ready"}>` (`components/swap.tsx`): it replaces the content at once and glides between their sizes. The same goes for loading → empty/error and signed in ↔ signed out (`ByViewer` does it). Data that is already cached shows at once, with no animation.
- **Skeleton looks** (owner, 2026-12-19): in menus and bars, plain rounded boxes the size of the buttons they stand for; for content (cards, lists, profiles), the detailed structure piece by piece (PRD §14.5). Anything only signed-in people have shows no skeleton to guests.
- **The signed-in person's own profile has no skeleton** (owner, 2026-12-19): the header's bell and account button, the phone bell and the Account page's profile card never wait for the profile. The session cookie is known before the first paint, so `ByViewer` shows the real buttons and the real card at once, at their final size; only the person's own text (initials, name, email) fades in when it arrives. Never an empty gap, never something that pushes its neighbours.
- **No skeleton for nothing** (owner rule, 2026-12-19): a skeleton promises content, so show one only when there is something to show. Never skeleton → empty state. Anything behind a click (popover, menu, sheet, tab) loads its data **with its trigger**, not on the click, so it opens straight into the list or the empty state; if it's opened sooner, show the skeleton only when something already known (a count, a badge) says there is content, else leave the space blank until the answer. Example: `widgets/site-header/notifications-menu.tsx`. Exception (owner, 2026-12-19): a dialog whose whole body is the list ("Deliver to") always shows skeletons while loading, since a blank dialog looks broken.
- **No scrollbar while something changes** (owner rule, 2026-12-19): a scrollbar must never flash when a state or height animates. Clip the animating box (`overflow-hidden`) and don't put `overflow-y-auto` on content that fits; a short preview (popover, menu) shows few enough items to need no scrolling.
- **Smooth everywhere, no jumps** (owner rule, PRD §14.1): everything looks good and is animated; nothing may jump. Before finishing any UI, look for every place that can change height, appear/disappear or push other elements, and animate it: height via `grid-template-rows: 0fr ↔ 1fr` or `motion` `layout`/`AnimatePresence`; overlays animate in **and out** (stay mounted until the exit ends); control state changes transition; content swaps glide (`Swap`, `Glide`), without fading; numbers roll; late-loading things reserve their space. No press effects: nothing scales, fills or changes on `:active` (owner, 2026-12-15); the only press feedback is the ripple from the pointer, on every button and every link that looks like one: `Button` has it, anything else takes `<Ripple />` (`ui/ripple.tsx`, PRD §14.1). Hovers transition. Use `motion` as in inventory-app; respect `prefers-reduced-motion`. **Filters, tabs, search, sort and pagination always animate the results** (height glides, counts roll), and every element that enters, exits or moves animates; anything that appears with a jump is a bug.
- **Every number animates** (owner rule, PRD §14.1): prices, totals, balances, KPIs, chart values, ratings, counts, badges, timers. It counts up from 0 once, when its page opens, whether it is in view or not (owner, 2026-12-19): never on scroll, on Back, or for what appears later (more products, another sort, a menu), which shows its value at once. When the value changes it counts/rolls on from the old one, never from 0. Always render numbers through the shared `AnimatedNumber` (locale digits via `Intl`, `tabular-nums`); never print a raw changing number. Reduced motion shows the final value.
- Heart (save) button: no custom lists → save to Favorites at once; otherwise open "Save to list" first. A filled heart removes the product from every list at once, never a sheet (owner, 2026-12-20). The fill pop + burst of small hearts plays after the save; like/dislike burst thumbs. All three are the one `ReactionButton` (PRD §4.6).
- Light theme only: no dark mode, no theme toggle (PRD §14.3, D24).
- **Phones must feel like a native app** (PRD §14.4), not a shrunk website:
  - bottom tab bar (Home, Categories, Cart, Products, Account; wishlist lives under Account) on storefront/account; top app bar with back arrow + title on inner screens;
  - focused tasks (auth, sign-in code, filters, address, checkout, variant pick) are full-screen with one full-width primary button pinned to the bottom;
  - bottom sheets instead of dialogs/dropdowns (every dialog goes through `ResponsiveDialog`: a dialog on desktop, a drawer on phones; features never import a raw Dialog or Sheet, PRD §14.7);
  - sticky bottom action bars on product and cart; horizontal snap rows; 2-column grids;
  - safe-area insets, 44px targets, 16px inputs (their placeholders stay 14px: a global `::placeholder` rule in globals.css does it, owner 2026-12-20; never size a placeholder up), no hover-only UI.
  - the floating glass tab bar, the home top bar (location · language · bell) and the full-screen search morph follow PRD §14.4 exactly;
  - follow the PRD §14.4 "Phone spacing system" (16px edges, 28px between sections, 12px title → content, scrollers keep 16px at both ends); every desktop change must land on phones too.
- Build every screen mobile first, then check it at 390px and 1440px and in an RTL locale before calling it done.
- Label every control and keep it keyboard reachable.
- Auto-process is **admin-only knowledge** (PRD §4.13): only the admin panel shows its countdowns ("Auto-approval in 0:24") or "Waiting for an admin". Buyer and seller pages show the plain status (an "In review" label and "We will notify you once it is reviewed.") and update live, never mentioning a timer.

## Tests

Vitest + Testing Library for components with logic; Playwright smoke tests locally (PRD §18.2). To run only the tests you touched: `pnpm --dir client exec vitest run <file>`.

## Recipes

Filled in once the first full page exists (copy-the-reference pointers, as in inventory-app's client `CLAUDE.md`).

- Selects (PRD §14.6): always shadcn `Select`, or `Popover` + `Command` for searchable/multi; content in a Radix portal so dialogs never clip it; a phone `Drawer` for long lists. No native `<select>`, no hand-made dropdowns.
- Phone full-screen flows: the action bar is fixed to the screen bottom (tab bar hidden, page padded below); it never floats mid-page. Status pills stay on their text's line.
- Every list/table/panel ships an empty state (PRD §14.6): icon tile, title, one help line, one next-step button; "nothing yet" and "nothing matches" are worded differently.
- Sellers never create categories or sizes: the category tree comes from `GET /categories`; sizes are chips from the category's options; numbers are validated against the attribute's min/max; only colors are free (name + hex).
- Image uploads (PRD §14.6): one `ImageUpload` component: dashed drop zone → file row (thumbnail, name, size, Replace / Remove); validate JPEG/PNG/WebP ≤ 5 MB on pick and on the server. Product photos: same zone with `multiple` (transparent PNG/WebP, PRD §14.8), then a checkerboard grid of real photos only.
- Panels (PRD §14.6): status badges are outlined dot pills (white, grey border, colored dot = meaning); the panel container matches the header width (sidebar stays 272px); row actions live in one ⋯ menu (Edit first, Delete last), never a pencil beside it; selected rows are light grey, never red/black; every panel table and growing list is paginated on desktop (20 per page, `?page=` in the URL, bar hidden on a single page; PRD §14.6 lists which); **phones have no pagination bar**: they load the next 20 on scroll with a "Loading more…" row; rows that open a page end with a chevron column (PRD §12.8).
