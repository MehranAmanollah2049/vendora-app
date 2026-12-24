# Vendora — Product Requirements Document

> Status: Draft v1 · Last updated: 2026-12-12
> Scope: the whole product: the `client/` app, the `server/` app and the repository that holds them.
> This is the **single source of truth** for requirements, the API contract, data model, permissions, security and workflow. The work plan will live next to it in `docs/tasks/` (written after this PRD is approved).

**Project docs (all under `docs/`):**

| Path               | What it is                                                                                                     |
| ------------------ | -------------------------------------------------------------------------------------------------------------- |
| `docs/PRD.md`      | This document: what we build and why, and the rules for building it                                            |
| `docs/tasks/`      | Phases (one per page area) and tasks (one page each, one PR), one folder per phase (`<NN-phase-name>/task.md`) |
| `docs/GLOSSARY.md` | Domain vocabulary (created in Phase 0)                                                                         |
| `docs/adr/`        | Architecture decision records for hard-to-reverse choices (created in Phase 0)                                 |
| `docs/agents/`     | Configuration for Matt Pocock's skills (created in Phase 0)                                                    |

**How this document is organized:** §1 overview · §2–8 shared product rules, data model, auth, realtime and the API contract (both apps build against these) · §9 server · §10–14 client · §15–17 environments, deployment, repository and workflow · §18 testing · §19 decisions and risks · §20 roadmap.

**Reference project:** `~/inventory-app` (same owner, same machine). Its repository layout, tooling, auth system, git workflow and deploy setup are reused here **as-is** unless this document says otherwise. Where a section says "as in inventory-app §X", the inventory-app PRD section and its code are the reference implementation to port.

---

## 1. Overview

### 1.1 Product

**Vendora** is a multi-language, multi-category online marketplace (inspired by the logic of Digikala, not its UI). People buy products of many kinds (phones, laptops, home appliances, fashion, books…). Products are sold by:

- **Vendora itself** (the platform store, run by admins): 100% of the money goes to the platform.
- **Third-party sellers**, each with their own store and seller panel: the seller gets the sale minus a **commission** (default **5%**) that goes to the platform.

One product exists **once** in the catalog. Many sellers can sell it, each with their own price, stock, warranty and shipping time. The product page shows one product and lets the buyer pick a variant (e.g. color, storage) and then the seller to buy from.

**This is a practice / portfolio project.** Payments, shipping and approvals are **simulated**:

- Payments go through **MockGateway** (Stripe template); no real money moves.
- Nothing is shipped. **Sellers move their own shipments** (checking → sending with a tracking number → delivered), and when the admin's **Auto-process** setting is on, shipments also advance by themselves every **X seconds** (default 10) (§4.13).
- Approval requests (become a seller, become an admin, new products, withdrawals…) follow the same Auto-process setting.

### 1.2 Architecture and the API-only connection

Same as inventory-app §1.2:

- `client/` (Next.js) and `server/` (Express + MongoDB) are **independent apps** in one GitHub repository (`vendora-app`). The root is a pnpm-workspace monorepo **for project management only**: git, root scripts, hooks, CI, this PRD and the tasks, Claude Code files, skills config.
- The apps share **no code**, config, env or lockfile. They connect **only through the HTTP API** (`/api/v1`, §7). The client writes its own types from §7.
- The browser **never calls the API domain directly**: the client's Next.js app rewrites `/api/:path*` → `${API_URL}/api/:path*`, so auth cookies stay first-party.
- Machine-to-machine calls that need no cookies go **straight to the server domain**: the MockGateway webhook and QStash job callbacks (§8).
- Realtime: the server publishes events to **Pusher Channels**; the browser subscribes to private channels authorized by the server (§8.1).

```
Browser ──/api/v1──▶ client (Next.js, Vercel) ──rewrite──▶ server (Express, Vercel) ──▶ MongoDB Atlas
   ▲                                                         │  │  │
   └──────── Pusher Channels (websocket) ◀─── publish ───────┘  │  └──▶ Vercel Blob (images)
                                                               │
            MockGateway ──webhook──▶ server ◀──callback── QStash (delayed jobs)
                                       └──▶ Gmail SMTP · Gemini (translate) · Google/Telegram OAuth
```

### 1.3 Goals

- A polished, realistic marketplace that a recruiter can **use end to end in a few minutes**: browse, filter, buy with a test card or wallet, watch the order move in realtime, become a seller, list a product, become an admin and run the store.
- Clean catalog: **no duplicate products**; sellers attach offers to existing products.
- Dynamic product types: each category defines its own attributes, which drive the spec table, the filters and the variant picker.
- 4 languages (en default, fa, ar, ckb) with full RTL support. Light theme only (D24).
- **$0 to run in production** (Vercel Hobby, MongoDB Atlas M0, Vercel Blob, Pusher Sandbox, Upstash QStash free, MockGateway free, Gemini free tier, Gmail SMTP).

### 1.4 Non-goals (v1)

- Real payments, real shipping carriers, invoices/tax.
- Returns after delivery (only cancel-before-sending, §4.12).
- Email notifications other than auth emails (notifications are in-app only, §4.19).
- Native mobile apps. Multi-currency (prices are **USD** only).
- Seller-to-buyer chat. Product bundles. Subscriptions.

---

## 2. Roles and permissions

### 2.1 Roles

| Role       | How you get it                                                            | What it adds                                                                              |
| ---------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| **Guest**  | not signed in                                                             | browse, search, filter, compare, guest cart (local)                                       |
| **User**   | sign up (email, Google) — every account starts here                       | buy, wallet, favorites, reviews, Q&A, addresses, notifications, requests                  |
| **Seller** | a **user** whose **Seller request** was approved → they own one **Store** | seller panel: offers, product submissions, shipments, earnings, withdrawals, seller codes |
| **Admin**  | a user whose **Admin request** was approved, or the seeded admin          | admin panel: everything, and they sell as the **Vendora** platform store                  |

- Roles are **additive**: a seller and an admin are still users and can buy. Stored as `User.role: "user" | "admin"` plus `User.storeId` (set ⇒ seller).
- **All admins are equal** (owner decision, D9): any admin can change settings, approve requests, promote or demote other admins. Only rule: an admin cannot demote or deactivate **themselves**, and the **last active admin** cannot be demoted or deactivated (`409 LAST_ADMIN`).
- The platform store **Vendora** (`Store.isPlatform = true`) is created by the seed. It has no owner; every admin manages it from the admin panel.

### 2.2 Permission matrix (summary)

| Capability                                                             | Guest | User | Seller                     | Admin   |
| ---------------------------------------------------------------------- | ----- | ---- | -------------------------- | ------- |
| Browse, search, filter, compare, product pages                         | ✅    | ✅   | ✅                         | ✅      |
| Cart                                                                   | local | ✅   | ✅                         | ✅      |
| Checkout, orders, wallet deposit                                       |       | ✅   | ✅                         | ✅      |
| Review a product, ask/answer questions, vote (posts wait for approval) |       | ✅   | ✅                         | ✅      |
| Favorites lists, addresses, recent visits                              |       | ✅   | ✅                         | ✅      |
| Send Seller / Admin request                                            |       | ✅   | admin request only         | —       |
| Create offers on existing products                                     |       |      | own store                  | Vendora |
| Submit new products / suggest product edits                            |       |      | ✅ (review queue)          | direct  |
| See own shipments, change shipment status                              |       |      | own store                  | Vendora |
| Earnings, withdrawals, seller discount codes                           |       |      | own store                  | ✅ all  |
| Catalog admin (categories, attributes, brands)                         |       |      |                            | ✅      |
| Approve/reject requests, submissions, withdrawals                      |       |      |                            | ✅      |
| Users, sellers, platform codes, settings, audit                        |       |      |                            | ✅      |
| Approve / reject / hide reviews, questions, answers                    |       |      | report only (own products) | ✅      |

**Only the store that ships a shipment changes its status** (approved 2026-12-13): the seller for their store, and admins only for the Vendora store (they are its seller). Admins see every shipment in the admin panel but **never change or cancel another store's shipment**. Auto-process (§4.13) is the only other thing that moves a shipment, and the seller can still act by hand while it is on.

### 2.3 Scoping rules

- Every seller endpoint is scoped by `req.auth.user.storeId`; a seller can never read or write another store's offers, shipments, earnings or codes (`404`, not `403`, to avoid leaking ids).
- A suspended store's offers are hidden from the storefront; the owner can still sign in and see the seller panel read-only.
- The commission rate and platform revenue are visible in the **admin panel**. Sellers see **their own** commission per shipment and their net amount (the user asked: "we let the seller know"). Buyers never see commission.

---

## 3. Data model

MongoDB with Mongoose, replica set (transactions are needed for money, stock and orders). Money is **integer cents (USD)**. Dates are UTC. Every collection has `createdAt`/`updatedAt`.

**Localized text** (`L10n`) is `{ en: string; fa?: string; ar?: string; ckb?: string }`. `en` is required; readers fall back to `en` when a locale is missing (§4.20).

### 3.1 User

| Field                 | Type                          | Rules                                                 |
| --------------------- | ----------------------------- | ----------------------------------------------------- |
| name                  | string                        | 2–80                                                  |
| email                 | string                        | unique, lowercased                                    |
| passwordHash          | string?                       | argon2id; absent for Google-only accounts             |
| emailVerifiedAt       | Date?                         |                                                       |
| pendingEmail          | string?                       | email change in progress                              |
| googleId              | string?                       | unique sparse                                         |
| telegramId / Username | string?                       | unique sparse                                         |
| role                  | `user` \| `admin`             | default `user`                                        |
| status                | `active` \| `deactivated`     |                                                       |
| storeId               | ObjectId?                     | set when the seller request is approved               |
| avatarUrl             | string?                       |                                                       |
| locale                | `en` \| `fa` \| `ar` \| `ckb` | last chosen UI locale (used for server-rendered text) |
| notificationPrefs     | `{ [category]: boolean }`     | in-app toggles per category (§4.19), default all on   |
| lastLoginAt           | Date?                         |                                                       |

### 3.2 Auth collections (ported from inventory-app §3.2, §3.3, §3.9)

- **Session** (one per signed-in device), **OneTimeToken** (email verification, password reset), **CodeChallenge** (6-digit sign-in / sign-up code), **RateLimit** (fixed window, TTL). Same fields and rules as inventory-app. Invite tokens are **dropped** (no invites, §5).

### 3.3 Category

| Field      | Type           | Rules                                                                                 |
| ---------- | -------------- | ------------------------------------------------------------------------------------- |
| name       | L10n           | full name, e.g. "Beauty & Personal Care" (page titles, breadcrumbs)                   |
| shortName  | L10n?          | one or two words, e.g. "Beauty" (tiles, rows, menus); falls back to name              |
| slug       | string         | unique, kebab-case, English                                                           |
| parentId   | ObjectId?      | tree; max depth 3 (e.g. Mobile → Phones → Android phones)                             |
| ancestors  | ObjectId[]     | materialized path for subtree queries                                                 |
| icon       | string?        | Hugeicons export name from the client's icon set, e.g. `SmartPhone01Icon` (mega menu) |
| image      | string?        | transparent image URL (category tiles and the home category row, §14.8)               |
| attributes | AttributeDef[] | defined at any level; a category **inherits** its ancestors' attributes               |
| order      | number         | sort among siblings                                                                   |
| isActive   | boolean        |                                                                                       |

Products can only be placed in a **leaf** category.

**Who owns what** (approved 2026-12-14): categories, their attributes and their option lists (size charts such as `XS–XXL` or `EU 38–46`) are **admin-only** (§12.8 attribute builder). Sellers load the whole tree from `GET /categories` and pick a leaf; they can never create, rename or move a category. Sellers choose **sizes** and other `select` variant options only from the category's options (anything else is `422 VALIDATION`), enter `number` specs within `min`–`max` in the attribute's unit, and may add **their own colors** (§4.2).

**AttributeDef** (embedded):

| Field        | Type                                                                    | Notes                                                                                                                                                                                              |
| ------------ | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| key          | string                                                                  | stable, `snake_case`, unique across the category's inherited set                                                                                                                                   |
| name         | L10n                                                                    |                                                                                                                                                                                                    |
| group        | L10n                                                                    | spec-table section, e.g. "Display", "Camera"                                                                                                                                                       |
| type         | `text` \| `number` \| `select` \| `multiselect` \| `boolean` \| `color` |                                                                                                                                                                                                    |
| unit         | string?                                                                 | for `number`: "GB", "mAh", "inch"                                                                                                                                                                  |
| min, max     | number?                                                                 | for `number`: allowed range, checked on the server ("6–100 mm")                                                                                                                                    |
| options      | `{ value, label: L10n, hex? }[]`                                        | for `select`/`multiselect`/`color`                                                                                                                                                                 |
| isRequired   | boolean                                                                 | required on product create                                                                                                                                                                         |
| isFilterable | boolean                                                                 | shown in the product-list filters (§4.17)                                                                                                                                                          |
| isVariant    | boolean                                                                 | a **variant axis** (§4.2). Only `select` or `color`                                                                                                                                                |
| isIdentity   | boolean                                                                 | changing it makes a different product (§4.1). Locked for sellers                                                                                                                                   |
| better       | `higher` \| `lower` \| null                                             | for `number`, and for a `select` whose options are amounts ("12 GB", "1 TB"): which way is better (RAM higher, weight lower); marks the **Best** value on `/compare` (§12.12). Null = never marked |

### 3.4 Brand

`name: L10n`, `slug` (unique), `logo`, `description: L10n?`, `categoryIds: ObjectId[]` (where it appears in filters/menu), `isActive`, `featuredOrder?: number` (set = shown in the home "Featured brands" slider, in this order, max 16).

### 3.5 Store

| Field        | Type                                                  | Rules                                                                                                                                                                                                      |
| ------------ | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| name         | string                                                | 2–60, unique (case-insensitive)                                                                                                                                                                            |
| slug         | string                                                | unique                                                                                                                                                                                                     |
| ownerId      | ObjectId?                                             | null for the platform store                                                                                                                                                                                |
| isPlatform   | boolean                                               | exactly one: **Vendora**                                                                                                                                                                                   |
| logo         | string?                                               |                                                                                                                                                                                                            |
| description  | L10n?                                                 |                                                                                                                                                                                                            |
| contact      | `{ email, phone }`                                    |                                                                                                                                                                                                            |
| address      | `{ country, city, line1 }`                            | shown on the public store page (city + country only); `country` is ISO-2                                                                                                                                   |
| businessType | `individual` \| `company`                             |                                                                                                                                                                                                            |
| status       | `active` \| `suspended`                               |                                                                                                                                                                                                            |
| rating       | `{ avg, count }`                                      | cached, from buyer reviews (§4.15)                                                                                                                                                                         |
| stats        | `{ salesCount, productCount, shipsInDays, hasDeals }` | cached; `shipsInDays` = median over active offers, `hasDeals` = an offer with an active sale                                                                                                               |
| likes        | int                                                   | cached count of StoreLike (§3.23)                                                                                                                                                                          |
| returnDays   | `0` \| `7` \| `14` \| `30`                            | default 14; the return window buyers see on the store page and every offer (0 = "No returns"). Set by the store's seller in Store settings; Vendora's by admins in Settings → Vendora store (§12.7, §12.8) |

### 3.6 Product (shared catalog entry)

| Field         | Type                                                                                                          | Rules                                                                                                                                               |
| ------------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| title         | L10n                                                                                                          | 3–200                                                                                                                                               |
| slug          | string                                                                                                        | from `title.en`, unique                                                                                                                             |
| categoryId    | ObjectId                                                                                                      | leaf category                                                                                                                                       |
| brandId       | ObjectId?                                                                                                     |                                                                                                                                                     |
| description   | L10n                                                                                                          | rich text (limited Markdown)                                                                                                                        |
| images        | `{ url, alt? }[]`                                                                                             | 1–10, first is the cover                                                                                                                            |
| specs         | `{ [attrKey]: string \| number \| boolean \| string[] }`                                                      | non-variant attributes, validated against the category's AttributeDefs                                                                              |
| variantAxes   | string[]                                                                                                      | attribute keys used as variant axes (subset of the category's `isVariant`)                                                                          |
| colors        | `{ value, label: L10n, hex, status: pending \| approved, storeId }[]`                                         | seller colors of the `color` axis (§4.2); buyers see a `pending` one, its variants and offers only once an admin approves it                        |
| status        | `pending` \| `approved` \| `rejected` \| `hidden` \| `merged`                                                 |                                                                                                                                                     |
| createdBy     | `{ userId, storeId? }`                                                                                        | storeId null ⇒ created by an admin                                                                                                                  |
| rejectReason  | string?                                                                                                       |                                                                                                                                                     |
| mergedInto    | ObjectId?                                                                                                     | when `merged`; old URLs redirect (§4.1)                                                                                                             |
| stats         | `{ ratingAvg, ratingCount, salesCount, sales30d, viewCount, minPrice, maxDiscountPct, inStock, sellerCount }` | cached on offer/order/review changes, drives sorting and list cards; `sales30d` = items delivered in the last 30 days (compare "bought this month") |
| reviewSummary | `{ text: L10n, pros: L10n[], con: L10n?, count, madeAt }?`                                                    | AI review summary (§4.15.2); `null` until made or below 3 approved reviews; `count` = the approved reviews it was made from                         |
| searchText    | string                                                                                                        | normalized title (all locales) + brand + category names (§4.18)                                                                                     |

Indexes: `{ categoryId, status, 'stats.minPrice' }`, `{ brandId }`, `{ 'specs.<filterable keys>' }` via a wildcard index on `specs`, `{ searchText }`.

### 3.7 Variant

`productId`, `attrs: { [axisKey]: optionValue }` (e.g. `{ color: "black", storage: "256" }`), `sku` (generated), `image?` (a product image index for this variant). Unique `{ productId, attrs }`. A product with no variant axes has exactly one variant with `attrs: {}`.

### 3.8 Offer (a store selling one variant)

| Field                     | Type                              | Rules                                                                       |
| ------------------------- | --------------------------------- | --------------------------------------------------------------------------- |
| storeId                   | ObjectId                          |                                                                             |
| productId                 | ObjectId                          |                                                                             |
| variantId                 | ObjectId                          | unique `{ storeId, variantId }`: one offer per store per variant            |
| price                     | int (cents)                       | ≥ 1                                                                         |
| salePrice                 | int?                              | < price                                                                     |
| saleStartsAt / saleEndsAt | Date?                             | sale active only in the window; `saleEndsAt` drives the countdown (§4.21)   |
| saleSold                  | int?                              | units sold in the current sale, the "N% sold" bar (§14.5); 0 for a new sale |
| saleRepeats               | boolean?                          | demo seed only: the sale starts again when it ends (§18.3)                  |
| stock                     | int                               | ≥ 0                                                                         |
| reserved                  | int                               | held by unpaid orders (§4.9); every public `stock` is `stock − reserved`    |
| warranty                  | `{ months: int, text?: L10n }`    | 0 = no warranty                                                             |
| shipsInDays               | int                               | 0–30, shown as "Ships in N days"                                            |
| note                      | L10n?                             | condition / seller note, ≤ 200 chars ("Sealed box, original")               |
| status                    | `active` \| `paused` \| `pending` | `pending`: on a seller color in review (§4.2); buyers see `active` only     |

**Effective price** = `salePrice` while the sale window is active, else `price`.

### 3.9 ProductEditSuggestion

`productId`, `storeId`, `userId`, `field: title | description | images | specs`, `text`, `status: pending | approved | rejected`, `decidedBy`, `reason?`. On `title` and `description`, `text` is the new English text an approval applies; on `images` and `specs` it is a note the admin applies by editing the product (owner, 2026-12-23: the seller's dialog is a field picker and one text box, board `SellerProduct`). Never `isIdentity` specs or category.

### 3.10 Cart

`userId` (unique), `items: { offerId, qty, price }[]` (max 50 lines, qty 1–10 and ≤ available; `price`: the unit price when it was added, so a change can be shown), `version` (+1 per change; a change that lost a race runs again on the newer cart). Guests keep the same `items` in `localStorage`; it merges into the server cart at sign-in (§4.8).

### 3.11 Order and Shipment

**Order** (one checkout):

| Field       | Type                                                                                                    | Notes                                                     |
| ----------- | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| number      | string                                                                                                  | human, e.g. `VD-24-000123`, unique                        |
| userId      | ObjectId                                                                                                |                                                           |
| address     | Address snapshot                                                                                        | with its `label` ("Home")                                 |
| discount    | `{ codeId, code, amount }?`                                                                             | one code per order                                        |
| totals      | `{ itemsSubtotal, discount, shipping, total }`                                                          | cents                                                     |
| payment     | `{ method: wallet \| gateway, intentId?, url?, status: pending \| paid \| failed \| expired, paidAt? }` |                                                           |
| status      | `pending_payment` \| `paid` \| `completed` \| `cancelled` \| `expired`                                  | `completed` when every shipment is delivered or cancelled |
| expiresAt   | Date                                                                                                    | unpaid orders expire after 15 min (§4.9)                  |
| checkoutKey | string?                                                                                                 | the `Idempotency-Key` it was made with, unique per user   |

**Shipment** (one per store in the order; separate collection for seller queries):

| Field            | Type                                                                                    | Notes                                                                                                                                          |
| ---------------- | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| orderId, storeId | ObjectId                                                                                |                                                                                                                                                |
| items            | `{ offerId, productId, variantId, title: L10n, image, variantLabel, unitPrice, qty }[]` | snapshots; title L10n, `variantLabel` English. `saleStartsAt?`: the sale it was bought in, so a cancel gives `saleSold` back to that sale only |
| subtotal         | int                                                                                     | items at effective price                                                                                                                       |
| sellerDiscount   | int                                                                                     | from a seller code (§4.14)                                                                                                                     |
| platformDiscount | int                                                                                     | share of a platform code (§4.14)                                                                                                               |
| shippingFee      | int                                                                                     | platform flat fee (§4.11)                                                                                                                      |
| commissionRate   | number                                                                                  | snapshot of settings at order time (0 for Vendora)                                                                                             |
| commission       | int                                                                                     | `round((subtotal − sellerDiscount) × rate)`                                                                                                    |
| sellerNet        | int                                                                                     | `subtotal − sellerDiscount − commission`                                                                                                       |
| arriveBy         | Date                                                                                    | order time + the store's longest `shipsInDays` in it: the promised day                                                                         |
| status           | `awaiting_payment` \| `paid` \| `checking` \| `sending` \| `delivered` \| `cancelled`   |                                                                                                                                                |
| history          | `{ status, at, by: "auto" \| "buyer" \| "seller", userId?, note? }[]`                   | timeline shown to buyer, seller, admin                                                                                                         |
| autoAt           | Date?                                                                                   | when auto-process will move it next (shown as a countdown)                                                                                     |
| tracking         | `{ number, carrier, setAt, by }?`                                                       | set when it goes to `sending` (§4.13.1); shown to the buyer                                                                                    |

### 3.12 Money: Account and LedgerEntry (immutable ledger)

Same idea as inventory-app's stock ledger (ADR 0003): balances only change by appending ledger entries, inside a transaction that also updates the cached balance.

- **Account**: `{ owner: "user:<id>" | "store:<id>" | "platform", available: int, pending: int }`.
  - `user:<id>`: the buyer **wallet** (only `available`).
  - `store:<id>`: seller **earnings** (`pending` until delivered, then `available`).
  - `platform`: commissions, Vendora sales, shipping fees, minus platform-funded discounts. Vendora's own sales wait in its `pending`, as `sale_pending`; the rest is in `available`.
- **LedgerEntry**: `{ accountId, bucket: available | pending, amount: ±int, balanceAfter, kind, ref: { orderId?, shipmentId?, withdrawalId?, paymentIntentId? }, at }`.
  - kinds: `deposit`, `order_payment`, `order_refund`, `sale_pending`, `sale_released`, `sale_reversed`, `commission`, `shipping_fee`, `platform_discount`, `withdrawal`, `withdrawal_reversed`, `admin_adjustment`.
- Wallets and stores can never go below zero (conditional update; `409 INSUFFICIENT_FUNDS`). Only the platform can: it pays for platform codes.
- The entries of one payment add up to exactly what the buyer paid.

### 3.13 Withdrawal

`storeId`, `amount`, `bank: { holderName, iban }` (fake, format-checked only), `status: pending | approved | rejected`, `decidedBy: "auto" | adminId`, `reason?`, `autoAt?`.

### 3.14 Request (become seller / become admin / close store)

| Field     | Type                                                                                                                                                         | Notes                                   |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------- |
| type      | `seller` \| `admin` \| `close_store`                                                                                                                         |                                         |
| userId    | ObjectId                                                                                                                                                     | at most one `pending` per user per type |
| payload   | seller: `{ storeName, storeSlug, description, businessType, contact: { email, phone }, address: { country, city, line1 }, logo? }`; admin, close_store: `{}` |                                         |
| status    | `pending` \| `approved` \| `rejected` \| `cancelled`                                                                                                         | user can cancel while pending           |
| decidedBy | `"auto"` \| adminId                                                                                                                                          |                                         |
| reason    | string?                                                                                                                                                      | required on reject                      |
| autoAt    | Date?                                                                                                                                                        | countdown shown to the user             |

### 3.15 DiscountCode and Redemption

**DiscountCode**:

| Field             | Type                                                                          | Rules                                                             |
| ----------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| code              | string                                                                        | unique, uppercase A–Z 0–9 `-`, 4–20                               |
| storeId           | ObjectId?                                                                     | null ⇒ **platform code** (admin); set ⇒ **seller code**           |
| type              | `percent` \| `fixed`                                                          |                                                                   |
| value             | number                                                                        | percent 1–90, or cents                                            |
| maxDiscount       | int?                                                                          | cap for percent codes                                             |
| minSubtotal       | int                                                                           | over the **eligible** items                                       |
| startsAt / endsAt | Date                                                                          | `endsAt` optional: none ⇒ the code never ends                     |
| totalLimit        | int?                                                                          | null = unlimited                                                  |
| perUserLimit      | int                                                                           | default 1                                                         |
| scope             | `{ categoryIds?: ObjectId[], brandIds?: ObjectId[], platformOnly?: boolean }` | empty = all eligible items; `platformOnly` only on platform codes |
| usedCount         | int                                                                           | incremented atomically at checkout                                |
| isActive          | boolean                                                                       |                                                                   |
| announcedAt       | Date?                                                                         | set once by Announce (§4.14.1); a code is announced at most once  |
| announcedTo       | int?                                                                          | recipients counted when sent                                      |

**Redemption**: `{ codeId, userId, orderId, amount }`, created at checkout with the order (like reserved stock, so a limit can never be passed), removed (and `usedCount` decremented) if the order expires or is fully cancelled.

### 3.16 Review, Question, Answer, Vote

- **Review**: `productId`, `userId`, `rating 1–5` (labels: Very bad, Bad, OK, Good, Excellent), `recommend: yes | unsure | no`, `title` (3–80), `pros: string[]` and `cons: string[]` (each up to 5 items of 2–80 chars), `body` (1–2000; no minimum, owner 2026-12-20), no photos or videos; `isBuyer` (has a delivered item of this product), `storeId?` (the store they bought from, if buyer), `variantLabel?`, `likes`, `dislikes`, `status: pending | approved | rejected | hidden` (every new or edited review starts `pending`, §4.15.1), `reason?` (why it was rejected or hidden), `autoAt?`. Unique `{ productId, userId }` (editable).
- **Question**: `productId`, `userId`, `body` (1–500), `answerCount` (approved answers), `likes`, `dislikes`, `status`, `reason?`, `autoAt?` (same states as Review).
- **Answer**: `questionId`, `userId`, `body` (1–1000), `badge: buyer | seller | admin | null` (computed at write time: admin > seller-of-this-product > buyer), `likes`, `dislikes`, `status`, `reason?`, `autoAt?` (same states as Review).
- **Translations** (5H, on all three): `lang` (the language it was written in, as Gemini detects it) and `translations: { [locale]: the written fields }` for every locale but `lang`; the fields themselves always stay as written. Both are missing until translated (§4.15.3).
- **Report**: `{ targetType: review | question | answer, targetId, storeId, userId, reason, note?, status: open | closed }`: a seller flags a post on a product their store sells (§4.15.1); admins see open reports on the post in the queue.
- **Vote**: `{ targetType: review | question | answer, targetId, userId, value: 1 | -1 }`, unique `{ targetType, targetId, userId }`. Voting again with the same value removes the vote; the other value switches it.

### 3.17 FavoriteList

`userId`, `name` (1–40), `isDefault` (each user has exactly one, "Favorites", created lazily, can't be deleted or renamed), `items: { productId, addedAt, offerIds?, fromCart? }[]` (max 200). `offerIds` (Favorites only): the offers of the product that were saved for later from the cart; `fromCart`: that is the only reason the product is in Favorites, so moving its last offer back takes it out again. Max 20 lists per user.

### 3.18 Visit (latest visits)

`{ userId, productId, visitedAt }`, unique `{ userId, productId }` (revisiting updates `visitedAt`). **TTL index: 7 days** on `visitedAt`. After each upsert, entries beyond the newest **20** are deleted. Signed-in users only.

### 3.19 Notification

`userId`, `category` (§4.19), `type` (e.g. `shipment.status_changed`), `params` (values for the client's translated template), `link`, `readAt?`. TTL 90 days. The **text is not stored**: the client renders `t("notifications.<type>", params)` in the viewer's locale.

### 3.20 Address

`userId`, `label` ("Home"), `recipientName`, `phone` (E.164), `country` (ISO-2), `city`, `line1`, `line2?`, `postalCode?`, `location: { lat, lng }`, `isDefault` (at most one per user, a unique index). Max 10 per user.

### 3.21 PricePoint (price history)

`{ variantId, productId, day: "YYYY-MM-DD", minPrice }`, unique `{ variantId, day }`. Upserted with `$min` whenever an offer's effective price changes and once a day for active offers when someone views the product (lazy, no cron). Kept 181 days (TTL on a `date` field), so the longest range is whole. Built in 5B: the request that counts a view (§4.5) calls `recordPrices` (`catalog/price-history.service.ts`); whatever changes an offer's price calls it too.

### 3.22 Settings (singleton)

| Field                   | Default | Notes                        |
| ----------------------- | ------- | ---------------------------- |
| autoProcess.enabled     | `true`  | §4.13                        |
| autoProcess.intervalSec | `10`    | 5–3600                       |
| commissionRate          | `0.05`  | 0–0.5; snapshot per shipment |
| shippingFee             | `500`   | cents per shipment           |
| freeShippingOver        | `null`  | cents; null = never free     |
| paymentTimeoutMin       | `15`    | unpaid orders expire         |

### 3.23 Other

- **Banner**: `placement: home | search` (home hero slides, the search popover promo), `image` (per locale optional), `link`, `title: L10n?`, `order`, `isActive`.
- **StoreLike**: `{ storeId, userId, createdAt }`, unique `{ storeId, userId }`. A social like (approved 2026-12-14): it only bumps `Store.likes` and powers "Most liked"; it is **not** a favorite and never appears in the user panel's Lists/Favorites.
- **SearchTerm**: `{ term (normalized), count, lastAt }` for trending searches; unique `term`, TTL 7 days on `lastAt`.
- **AuditLog**: admin actions (`settings.updated`, `request.approved`, `product.merged`, `user.role_changed`, `shipment.status_changed`…): `actorId | "auto"`, `action`, `entity`, `entityId`, `changes`, `at`. TTL 180 days.
- **WebhookEvent**: processed MockGateway event ids (idempotency), TTL 30 days.

---

## 4. Business rules

### 4.1 Catalog, products and duplicates

- A **Product** is the shared catalog entry: one per real-world product. Sellers sell it through **Offers** (§4.3).
- **Identity attributes** (`AttributeDef.isIdentity`, e.g. phone _model_, laptop _CPU_): values that, if changed, make it a different product. Together with brand, category and title they define the product.
- **Seller flow "Sell a product"**:
  1. Search the catalog (title, brand, category). Pick a product → create offers on its variants (§4.3). The seller **cannot** change the product's title, images, specs or category. They may **suggest edits** to non-identity fields (§4.1.2).
  2. Not found → **create a new product** (title in English, category, brand, images, specs, variant axes and the variants they stock, plus their offers). Before saving, the server runs a **duplicate check** (same brand + category and a similar title, or equal identity attributes) and shows possible matches; the seller confirms "this is a different product".
  3. A new product is `pending` and goes to the **review queue** (admin approves/rejects, or auto-approve, §4.13). The seller's offers on it go live when it's approved.
- **Admins** create products directly as `approved`, edit any product, hide it, or **merge** duplicates:
  - `merge A → B`: A's variants are mapped to B's by equal `attrs` (missing ones are created on B), A's offers move to B (if a store already has an offer on the target variant, the higher-stock one is kept and the other paused), reviews, questions and favorites move, stats recompute, A becomes `merged` with `mergedInto = B`. Old A URLs **308-redirect** to B.

#### 4.1.1 Product validation

- `specs` must match the category's (inherited) AttributeDefs: type, allowed options, required.
- `variantAxes` ⊆ attributes with `isVariant`. Each variant's `attrs` has exactly these keys with allowed option values; a `color` axis also accepts a **seller color** (§4.2).
- `number` specs must be finite and within the attribute's `min`–`max`; the error names the range and unit ("Enter a number from 6 to 100 mm.").

#### 4.1.2 Edit suggestions

- A seller with an active offer on a product can suggest changes to title, description, images and **non-identity** specs: "Suggest an edit" on the sell page's product head picks the field and takes one text, which for the title and description starts from the current English text (§3.9). One waiting suggestion per store, product and field. Admin approves (a new title or description is applied; a photo or spec note is applied by editing the product) or rejects with reason; auto-process applies.

### 4.2 Variants

- Variant axes come from the category (phones: `color`, `storage`; shirts: `color`, `size`; books: none).
- The product page shows axis pickers (color swatches, chips). Only combinations that exist as variants are selectable; an option that leads to nothing in stock is **disabled**, with the reason in its tooltip (§12.4). Picking an option keeps the choices above it and moves the ones below to something in stock. A product with nothing in stock at all opens with "Out of stock" in the buy box ("notify me" is out of scope v1).
- Variants are the **combinations of the chosen axis options** (colors × sizes); the seller sets an offer per combination.
- **Colors are free**: besides the category's color options, a seller may create a color with a **name** (2–24 characters, unique within the product, case-insensitive) and a **hex** (`#RRGGBB`). The server trims and normalizes the name, uppercases the hex and stores it as a product-level option `{ value: slug(name), label, hex }`. Seller colors show on the product page and in filters under the nearest category color by hue.
- **Sizes and other `select` axes are not free**: they come only from the category's option list (the admin's size chart); the wizard shows them as chips, never as a text field.
- A seller choosing **which variants they sell** ("unit availability") picks among existing variants and **may add a new variant** using the category's allowed option values for the product's axes (e.g. add "Blue" if `color` allows blue), or a new seller color (in review until an admin approves it; Vendora's, added by an admin, is approved at once). Adding a variant does not change the product, so it needs no approval. Adding a new **axis** is a product edit (suggestion).

### 4.3 Offers

- One offer per store per variant. Fields in §3.8. A seller sets price, sale price + window, stock, warranty, ships-in days and note. Can pause/resume or delete (delete only if no unpaid order reserves it; otherwise pause).
- **Buy box** (default seller shown on the product page): among active, in-stock offers of the selected variant, the lowest effective price; ties → higher store rating → Vendora first. The page also lists **all sellers** for that variant (price, warranty, ships-in, store rating, note, "Add to cart"), sorted by price.
- Products with no active in-stock offer show "Unavailable" and sink in default sorting.

### 4.4 Pricing and money

- Currency **USD** only, stored as integer cents, formatted with `Intl.NumberFormat(locale, { style: "currency", currency: "USD" })`. In fa/ar/ckb the digits are the locale's digits (§13.4).
- Discount % on cards = `round((price − salePrice) / price × 100)`.

### 4.5 Product cached stats

Recomputed in the same transaction as the change that affects them (offer change, paid order, review): `minPrice` (min effective price over active in-stock offers), `maxDiscountPct`, `inStock`, `sellerCount`, `ratingAvg/Count`, `salesCount`. `viewCount` is incremented on product view (one per IP, product and hour; a tiny RateLimit key) by its own request, `POST /products/:id/views`, as `GET /products/:idOrSlug` is publicly cached. The functions are in `catalog/product-stats.service.ts` (5A): `refreshOfferStats`, `refreshRating` and `addSales`, each taking the change's transaction session.

### 4.6 Favorites lists

- **Favorites** is the default list (one per user, created lazily, can't be renamed or deleted).
- **Heart button** (cards and product page):
  - The user has **no list besides Favorites** → one tap saves straight to Favorites, no question asked, and the heart animates (below).
  - The user has **other lists** → the tap opens **"Save to list"** (bottom sheet on phones, popover on desktop): every list as a row with a 2×2 mosaic of its newest product photos, its name, "N products" and an animated checkbox (Favorites first); own lists have a ⋯ menu to rename (the row turns into a name field) or delete (the row asks first) in place (owner, 2026-12-20); "New list" at the bottom, then "Done". The heart animates only after the pick is saved (product in at least one list). Closing without a pick changes nothing.
  - Tapping a filled heart removes the product from every list that holds it, with no sheet (owner, 2026-12-20); the heart empties, no burst. The toast's "Change" is the way to pick lists again.
  - A short toast confirms: "Saved to Favorites" (or the list name) with a "Change" action that opens the sheet.
  - The heart is filled whenever the product is in any list (from `GET /lists`).
- **Heart animation** (shared `ReactionButton`, owner-tuned 2026-12-15: smooth, modern, a small explosion, not showy): no press effect besides the button ripple (§14.1). On save the red fill eases in from 50% (0.45s), the icon pops softly (1 → 1.16 → 1, 0.6s), a faint red glow blooms behind it (0.8s), and **8 small filled hearts** (5–9px) burst out in a loose circle: a very fast launch that glides to a stop 18–28px away (`cubic-bezier(.1,.8,.25,1)`, 0.85–1.1s, up to 50ms delay), each with a little spin, shrinking and fading over the last half; sizes and places vary per burst. No ring, no squash. Each new save replays it. Unsave: the fill shrinks and fades, no burst. No layout shift. Reduced motion: color change only.
- Lists are private. Account → Lists: create, rename, delete (not Favorites; deleting a list deletes its items, after a confirm), open a list (product grid). Inside any list each product can be **removed** or **moved to another list** (a "Move to…" sheet listing the other lists; the item leaves this list and joins the target, with an animated exit).

### 4.7 Latest visits

- Opening a product page while signed in records a visit (§3.18): kept **7 days**, newest **20**. Shown in Account → Recent visits and as a "Recently viewed" row on the home page. "Clear all" and remove one.

### 4.8 Cart

- Lines are offers (seller + variant). Adding the same offer increases qty.
- Guest cart in `localStorage`; on sign-in (password, Google or Telegram alike) the client posts it to `POST /cart/merge` (qty summed, capped by stock and 10) the first time it reads the cart, and empties the local one. Guests see the same checked cart through `POST /cart/preview`, which stores nothing.
- **Saved for later** is kept in Favorites with the exact offer (§3.17): up to 20 on the cart page. It needs an account; a guest who presses it signs in first and comes back.
- The cart page groups lines **by store** (each group = a future shipment) and shows per line: image, title, variant, seller, warranty, effective price, qty stepper, and a ⋯ menu with "Save for later" (→ moves to default favorites list) and "Remove" (§12.5).
- Every cart read **revalidates**: price changes, out-of-stock, paused offers or hidden products are flagged on the line ("Price dropped from $X" / "Price went up from $X", "Only 2 left from this seller", "No longer available") and excluded from totals until fixed.
- Summary: items subtotal, item discounts (sale savings), shipping (per shipment), total. The **discount code is entered on the checkout payment step** (not in the cart), with apply/remove, showing which items it applies to (§12.5).

### 4.9 Checkout and stock reservation

1. **Address**: pick a saved address or add one (map picker, §4.22).
2. **Review**: shipments by store, shipping fee per shipment, ships-in dates.
3. **Payment method**: **Wallet** (only when `available ≥ total`; otherwise shown disabled with "Top up $X") or **Card (MockGateway)**. No split payments.
4. `POST /checkout { addressId, paymentMethod, items, total, discountCode? }` (`items` and `total`: what the buyer saw) → in one transaction:
   - revalidate cart and code; when the lines, a price or the total differ from what the buyer saw → `409 CART_CHANGED` with the cart as it is now (client shows what changed),
   - **reserve stock**: per offer `stock − reserved ≥ qty` conditional increment of `reserved`; units bought in a sale also count in `saleSold` (given back on expiry or cancel, unless another sale has started),
   - create the Order (`pending_payment`, `expiresAt = now + paymentTimeoutMin`) and Shipments (`awaiting_payment`),
   - **Discount code**: its use is claimed now, with the stock (§4.14); expiry and cancel give it back,
   - **Wallet**: debit wallet now → order `paid` (step 6) and return `{ order }`. A total of 0 is paid at once, whatever the method.
   - **Gateway**: create a MockGateway PaymentIntent (amount = total, `metadata.orderId`) and return `{ order, paymentUrl }`; the client redirects. The gateway is down → `502 PAYMENT_PROVIDER_ERROR`; the order stays and the same `Idempotency-Key` tries again. Coming back from the payment page and pressing Pay again leads to the same payment; if it was paid there meanwhile (no webhook yet), checkout asks the gateway, pays the order and the buyer goes to the result page (7E).
5. **Expiry**: a QStash job at `expiresAt` (always scheduled, independent of auto-process): if still unpaid → order `expired`, release reserved stock. A late successful payment for an expired order is credited to the buyer's **wallet** as `order_refund` (notification explains).
6. **Paid** (wallet debit, or webhook `payment_intent.succeeded`): order `paid`; per shipment `status: paid`; move `reserved` → sold (`stock −= qty`, `reserved −= qty`); ledger: seller `pending += sellerNet` (Vendora shipments credit `platform`), `platform += commission + shippingFee − platformDiscount`; product `salesCount`; notifications (buyer: order paid; sellers: new shipment); schedule auto-process (§4.13); clear the purchased lines from the cart.
7. **Return page** `/checkout/result?order=…`: shows the result. Because webhooks can be late, the page also calls `POST /orders/:id/payment/verify`, which asks MockGateway (`GET …/verify/{id}`) and applies step 6 idempotently. The order page updates live through Pusher either way.
8. **Failed / cancelled** payment: order stays `pending_payment` until expiry; the user can **retry payment** (new intent) or **cancel** (releases stock now).

### 4.10 Wallet (buyer)

- **Deposit only**: Account → Wallet → enter an amount ($1–$10,000, quick chips $10/$25/$50/$100/$250) → MockGateway → on success the ledger credits the wallet (webhook or verify, idempotent per intent).
- No withdrawal for buyers. Refunds land here (§4.12).
- Wallet page: balance card, deposit form, transaction list (filters: type, date range; infinite scroll).

### 4.11 Shipping fee

- One **platform flat fee** per shipment (`Settings.shippingFee`, default $5), optionally free when the **shipment** subtotal ≥ `freeShippingOver`. The fee goes 100% to the platform; no commission on it.
- Ships-in date on checkout = order date + max `shipsInDays` of the shipment's lines.

### 4.12 Cancellation and refunds

- A buyer can cancel a **shipment** while it's `paid` or `checking` (button on the order page; confirm dialog with reason). Not after `sending`.
- Effects (one transaction): shipment `cancelled`; stock restored; buyer wallet `+= shipment's paid amount` (`subtotal − sellerDiscount − platformDiscount + shippingFee`), refunded to the **wallet** even for card payments (simulation; stated in the UI); seller `pending −= sellerNet`; platform reverses its commission/fee/discount entries; if every shipment is cancelled, the order becomes `cancelled` and the code redemption is removed.
- The **store's seller** (admins for the Vendora store) can cancel a shipment while it's `paid` or `checking` (reason dialog), with the same effects. Admins cannot cancel another store's shipment.
- An unpaid order can be cancelled by the buyer at any time (releases stock, no money).

### 4.13 Auto-process (simulation engine)

The admin setting **Auto-process** (`Settings.autoProcess`) drives everything that would normally wait on a human:

| Item                     | Auto path (each step after `intervalSec`) | Manual (always available)                       |
| ------------------------ | ----------------------------------------- | ----------------------------------------------- |
| Shipment                 | `paid → checking → sending → delivered`   | **the store's seller**: next status             |
| Seller request           | approve                                   | approve / reject with reason                    |
| Admin request            | approve                                   | approve / reject with reason                    |
| Product submission       | approve                                   | approve / reject / edit then approve            |
| Edit suggestion          | approve                                   | approve / reject                                |
| Withdrawal               | approve                                   | approve / reject                                |
| Review, question, answer | approve                                   | approve / reject with reason; hide / show later |

Rules:

- When an item enters a waiting state and auto-process is **on**, the server sets `autoAt = now + intervalSec` and schedules a **QStash** message to `POST /internal/jobs/advance { kind, id, expectedStatus }` with that delay (§8.2).
- The job handler **re-checks everything**: auto-process still on, item still in `expectedStatus` (else no-op: an admin already acted). Then it applies the transition through the **same service function** the admin action uses (`by: "auto"`), publishes Pusher events, creates notifications and schedules the next step if any. Handlers are idempotent.
- Turning auto-process **off**: pending jobs become no-ops when they fire; `autoAt` is cleared on all waiting items.
- Turning it **on** (or changing the interval): the server re-schedules every waiting item at `now + intervalSec` (in batches; the count is small in a demo).
- **Shipments are the seller's** (approved 2026-12-13): the manual path is the store's seller (admins only for the Vendora store), never an admin acting on another store. A manual step cancels the pending job (it becomes a no-op on `expectedStatus`) and, when auto-process is on, schedules the next one from now. The seller panel shows each change live (Pusher, store channel) whether the seller, the buyer or auto-process made it.
- **Only admins see auto-process** (approved 2026-12-13): the countdowns ("Auto-approval in 0:24", "Next step in 0:24") and the on/off state appear **only in the admin panel**. Buyers and sellers never see that something moves on a timer: their pages just show the status (an "In review" label and "We will notify you once it is reviewed.") and change live (Pusher) with the time of each step. The seller shipment page shows the next-step button only.
- Admin and seller actions **never** depend on the setting.
- **Every row of the table above updates live** (owner, 2026-12-19): whoever has a page open that shows the item (the person waiting, the store, the admin queue, the public product page) sees the new state through Pusher (§8.1) without refreshing. These events are sent even when the matching notification category is off.
- Delivered: seller `pending → available` (`sale_released`), the buyer's items become reviewable with the Buyer badge, store `salesCount` updates.

#### 4.13.1 Tracking number

- Going to `sending` needs a **tracking number**. The seller can add it any time while the shipment is `paid`/`checking` (shown to the buyer only from `sending` on). "Mark as sending" uses that number; if none is set, its dialog opens with a generated number filled in, and the seller keeps it or types their own (6–30 letters, digits, spaces or dashes).
- **Auto-process on**: steps advance by themselves, and the seller can still add or change the number and move the status by hand at any time. On the `sending` step auto-process uses the seller's number if set, else generates one.
- **Auto-process off**: nothing moves until the seller acts; the server refuses `sending` without a number (`TRACKING_REQUIRED`).
- The same rules apply to Vendora's own shipments, handled by admins (`/admin/vendora/shipments`).
- Generated format: `VX` + 10 digits (e.g. `VX4829103377`), carrier **Vendora Express**. It is fake (nothing ships, §1), but the UI treats it like a real one and never says it is simulated.
- The seller can correct the number while the shipment is `sending` (`history` gets a `note`). Saving a number never changes the status or the auto-process timer.
- The buyer sees it on the order page under that shipment from `sending` on: "Tracking number VX4829103377 · Vendora Express" with a copy button, and in the "On its way" notification.

### 4.14 Discount codes

- **Platform codes** (admin) and **seller codes** (seller panel, scoped automatically to their own store's offers). One code per order.
- **Eligible items**: platform code → items matching its scope (categories incl. subcategories, brands, `platformOnly`); seller code → that store's items, further narrowed by its category/brand scope.
- Amount: percent of the eligible subtotal (capped by `maxDiscount`) or fixed (capped at the eligible subtotal). Distributed across shipments proportionally to their eligible subtotals (the cents left by rounding go one each to the largest).
- **Who pays**: platform codes are funded by the **platform** (seller net is computed before the discount; `platformDiscount` entry); seller codes are funded by the **seller** (reduce `sellerDiscount` and so the commission base).
- Validation errors (shown under the field): `CODE_NOT_FOUND`, `CODE_EXPIRED`, `CODE_NOT_STARTED`, `CODE_USED_UP`, `CODE_USER_LIMIT`, `CODE_MIN_SUBTOTAL` (with the missing amount), `CODE_NO_ELIGIBLE_ITEMS`.
- The limits are enforced again at checkout, by an atomic conditional update: the last use goes to one buyer, the other gets the error and pays nothing. An unpaid order holds its use until it expires (15 minutes).

#### 4.14.1 Announce a code

- A code's owner can **announce** it once, from the code form ("Announce to buyers" switch) or the code's ⋯ menu ("Announce to buyers", with a confirm dialog that says who gets it). Only active, unexpired codes; a paused code can't be announced.
- **Who receives it** (a `promotions` notification, §4.19; users with `promotions` off get nothing):
  - **seller code** → only users who have a **paid order with that store** (any status but cancelled-before-payment). Never all users: a store can't message people who never bought from it.
  - **platform code** (admin) → every user with `promotions` on.
- If the code starts later, the notification goes out at `startsAt` (QStash job), not before. The form and the confirm dialog show the audience size ("212 past buyers with promotions on"); the code row then shows "Announced Dec 2 to 198 buyers".
- Notification: title "{Store}: {CODE}, {10% off / $25 off}", body with the min order and end date; tapping it opens the store page (seller code) or the home page (platform code). Sent in batches; one per user per code.
- Category and brand scope pickers are searchable multi-selects whose options come from the server (`/seller/discount-codes/scope`, debounced search), limited to the store's own catalog; admins pick from the whole catalog.

### 4.15 Reviews (feedback)

- **Any signed-in user** can review a product (one per product, editable, deletable). Reviews by users with a delivered item of that product get a **Buyer** badge and record the store and variant they bought.
- Written in the review dialog (§14.7). Each review shows its rating, title, the recommend line, pros (green +) and cons (red −), the body, the author with the Buyer badge, and like/dislike buttons with counts.
- Product rating = average over visible reviews. **Store rating** = average over visible **buyer** reviews of items bought from that store.
- Review list: sort by **Most helpful** (likes − dislikes, default), **Newest**, **Buyers first**; filter by stars; summary block with the average, star histogram and count. Like/dislike per review (§3.16).
- Every review, question and answer is checked by an admin before anyone else sees it (§4.15.1).

#### 4.15.1 Approval of reviews, questions and answers (approved 2026-12-15)

- **New and edited** reviews, questions and answers start **In review** (`pending`). Only `approved` posts are public and count toward ratings, `answerCount`, store ratings and badges.
- **The author sees their own pending post** on the product page, on top of its list: a card "Your review" / "Your question" with an outlined **In review** pill (amber dot), the post itself and the note "Only you can see this until Vendora checks it. We will notify you once it is published."; each card has a ⋯ menu with **Edit** and **Delete** (owner, 2026-12-22); your own questions and answers can be edited the same way, and an edit goes back to **In review**. The toast after posting says "Thanks! Your review is in review. We will notify you once it is published." (same for questions and answers). Account → Reviews & questions shows **In review**, **Rejected** (with the admin's reason) and **Hidden** pills, and every review and question there has **Edit** and **Delete** buttons (owner, 2026-12-22).
- **Admins** approve or reject (with a reason: presets per type plus free text) in **Reviews & Q&A** (§12.8). An approved post can later be **hidden** (with a reason) and **shown** again.
- **Auto-process** (§4.13) approves pending posts after `intervalSec`, like the other queues; buyers and sellers never see a timer.
- **Sellers** (§12.7 Reviews & questions) see the approved reviews and questions of products their store sells. They **answer** questions (the answer gets the Seller badge and goes through approval like any answer) and **report** a post to the admins with a reason. They can't approve, hide or delete.
- **Notifications**: the author when their post is approved, rejected (with the reason) or hidden; the question author when an answer is approved; the product's sellers when a question is approved; admins on each new report (and on new posts while auto-process is off).

#### 4.15.2 AI review summary (5G, owner 2026-12-20)

- **What:** 2 short sentences (40 words at most): what buyers like most, then their main complaints. Written by **Gemini** (§8.3) from the product's **approved** reviews (the 60 most helpful: rating, title, pros, cons, text), in all four languages in one call (`fa` in the friendly tone of §4.20), and kept on the product (`reviewSummary`, §3.6). The same call picks up to **2 things buyers like** (`pros`) and their **main complaint** (`con`), 2–4 words each, for `/compare` (§12.12). Only with **3 or more** approved reviews; below that there is none.
- **When:** the first time the product page or a comparison with it is opened with 3+ reviews and none made yet (or one without `pros`, from before 5F); then **10 minutes after** the approved reviews change (approved, an approved one edited, hidden or deleted), so a burst of changes makes one new summary. It uses the free tier; a failed or nonsense answer keeps the old summary, and the next change or first view tries again. No key → none is made.
- **Shown:** the lavender "Review summary" pill (AiMagic icon) in the rating row scrolls to the card at the top of the review list: AiMagic + "Review summary", the text, "Written by AI from N reviews" (N = `count`). Neither shows without a summary.

#### 4.15.3 Translated reviews, questions and answers (5H, owner 2026-12-20)

- **What:** people write in any language; everyone reads in the page's language. Translated: a review's title, pros, cons and text; a question's and an answer's text. Names, variants and stores aren't.
- **When:** right after the post is saved (after the commit, so nobody waits for it), by Gemini (Groq when Gemini fails) into all four locales in one call (needs `GEMINI_API_KEY` or `GROQ_API_KEY`, §8.3; `fa` in the friendly tone of §4.20). An edit drops the old translations and makes new ones. Until then, or if it fails, the post shows as written. One with no translation (written before there was a key, or a failed try, e.g. Gemini's free tier answering 429) is translated the next time it is shown anywhere, at most once per 10 minutes per version of the post (owner, 2026-12-22). Translations are kept on the post (`lang`, `translations`, §3.16) and read from there; there is no stand-in translator: without a Gemini key posts read as written (owner, 2026-12-22). Once it is saved, the author's channel gets `review.updated` / `qa.updated`, so their open pages show "Translated" without a reload.
- **Shown:** under every translated review, question and answer, wherever it is listed (product and store pages, the author's own pending posts, and the user, seller and admin panels), "Translated · **Show original**" swaps in the text as written, and "Original · **Show translation**" goes back (owner, 2026-12-20; everywhere, owner 2026-12-22). One `useOriginal` hook (`client/modules/reviews/components/translated.tsx`) draws it; every endpoint that lists posts returns `original`. **Edit** always opens the text as written.
- **Product descriptions and specifications** show in the page's language too, without that line (owner, 2026-12-21). Descriptions are `L10n`, translated by "Translate all" (§4.20). One that has no translation is translated the first time its page is opened in that language (with a Gemini key): that visitor still reads English, and the next ones the translation, kept on the product. What a person translated is never replaced; a failure is tried again after 10 minutes. **Specifications** come from the category's own translations (§4.1.1), units included ("GB" → «گیگابایت»; names like iOS or USB-C stay).
- On the free tier Google may use the texts.

### 4.16 Questions and answers

- Any signed-in user can ask; any signed-in user, seller or admin can answer. Flat thread of answers under each question (like image 3), newest question first; answers sorted by most helpful.
- Answer badges: **Admin**, **Seller** (a store with an active offer on this product), **Buyer**.
- Asked and answered in the question dialog (§14.7). **Like/dislike on questions and on answers**: thumb buttons with counts under each one; your own vote shows filled. Notifications: the question author on each new answer; the product's sellers on each new question.
- Questions and answers go through the same approval as reviews (§4.15.1).

### 4.17 Product list, filters and sorting

All state lives in the URL (nuqs) so lists are shareable:

- **Filters** work with or without a category: a buyer can open `/products` (or search) with nothing selected. Sections, in this order:
  1. **Category** (tree, single category): with no category it lists the top categories (with their icons and counts); picking one drills down. Inside a category it shows "All categories" and each ancestor as back rows (start-side arrow, mirrored in RTL), the current category, then its children with counts; a leaf shows its siblings with itself highlighted (soft red). A chevron marks children that have children. The list fades/slides in on each change.
  2. **Brand** (multi, with counts): a "Search N brands" field, the first 6 brands, then "Show all N brands" / "Show less"; the open list scrolls inside the section.
  3. **Price**: range bar + two inputs joined by an arrow icon (mirrored in RTL). Each input is a 52px field with a 28px icon tile (dollar-circle for price, the attribute icon for number attributes) that turns soft red on focus, a small "From"/"To" label above the value (Plus Jakarta Sans 700, tabular) and the unit after it; focus = red border + 3px soft red ring. Bounds from the current result set. Number attributes use the same field.
  4. **Attributes**: every filterable attribute of the **deepest category shared by the whole result set** (a category inherits its ancestors' attributes, §3.3). With no category and mixed results there are none; a search whose results all sit in one category gets that category's attributes. Order: the category's attribute order with Color third; the first 3 are open. The UI follows the attribute **type**: `select` (sizes, storage, RAM, fit, age…) → **chips** (36px, 10px radius; selected = red border + soft red; an option with 0 results is grey, struck through and disabled); `multiselect` → **checkbox list** with counts; `color` → **swatch pills** (22px dot + name); `number` → **From/To inputs with the unit** (`in`, `mAh`, `MP`, `W`, `ml`, `kg`, `h`, `mm`…); `boolean` → a **switch**. Every category has its own set (the demo seed defines these; admins can add more in the attribute builder):

     | Category                     | Filters (besides the common ones)                                                                 |
     | ---------------------------- | ------------------------------------------------------------------------------------------------- |
     | Cell Phones & Accessories    | Color (inherited by its children)                                                                 |
     | › Cell Phones                | Storage, RAM, Screen size (in), Battery (mAh), Operating system, 5G                               |
     | › Cases & Covers             | Fits phone, Material, MagSafe                                                                     |
     | › Chargers & Cables          | Connector, Power (W), Cable length                                                                |
     | Laptops                      | Screen size (in), Processor, Color, RAM, Storage, Touchscreen                                     |
     | Headphones                   | Type (over-ear, on-ear, in-ear, earbuds), Connectivity, Color, Noise cancelling, Battery life (h) |
     | Cameras                      | Camera type, Resolution (MP), Color, Sensor size                                                  |
     | Wearables                    | Type, Case size (mm), Color, Works with (iPhone/Android), GPS, Waterproof                         |
     | Clothing, Shoes & Jewelry    | Color (inherited)                                                                                 |
     | › Men's / Women's › Clothing | **Size** (XS–3XL), Fit, Material                                                                  |
     | › Men's › Shoes              | **Shoe size (US 7–14)**, Width, Shoe type, Waterproof                                             |
     | › Women's › Shoes            | **Shoe size (US 5–11)**, Heel height, Width, Shoe type                                            |
     | Home & Kitchen               | Room, Material, Color, Capacity (L), Dishwasher safe                                              |
     | Beauty & Personal Care       | Skin type, Form, Volume (ml), Fragrance-free, Cruelty-free                                        |
     | Sports & Outdoors            | Sport, Size, Color, Weight (kg)                                                                   |
     | Toys & Games                 | Age, Toy type, Pieces, No batteries needed                                                        |
     | Books                        | Format, Language, Genre, Pages                                                                    |

  5. **Customer rating**: radio rows with 5 stars drawn (amber `#F5A524` filled, grey outline) + "& up": Any · 4 & up · 3 & up.
  6. **Discount**: Any · On sale · 10% off or more · 25% off or more · 50% off or more (the discount on the card now, as the sort compares it).
  7. **Seller** (multi, with counts): **Vendora first with an "Official" badge**, then the seller stores.
  8. **Availability & delivery** (switches): In stock only · Ships within 1 day (an in-stock offer with `shipsInDays ≤ 1`) · With warranty (`warranty.months > 0`).
- Section look (desktop sidebar and phone sheet alike): one **collapsible accordion section per filter** that **opens and closes smoothly** (height via `grid-template-rows: 0fr → 1fr`, 0.2s, no fade; the chevron rotates 180°; closed content is hidden from tab order): icon + name + a soft grey count pill of active values (`#EDEEF0` with dark text; filter state stays quiet, red is for actions and prices) (optically centered, §14.5) + chevron (like the owner's image 10). Custom **checkboxes** (20px, 6px radius, 1.5px grey border; hover darkens the border and tints the row `#F6F6F7`; checked: red fill with a soft red shadow and a white tick that **draws itself** (stroke-dashoffset, 0.28s); pressing shows the ripple of §14.1) and **radios** (round; checked: red fill and a white 8px center dot that springs in from 0). Unchecking runs the same transitions backwards. Counts end-aligned in small grey tabular numbers. **No scroll areas inside the filters**: the sidebar is not sticky and has no own scrollbar, and long lists ("Show all N brands") expand in place with the same smooth height animation. The sidebar header shows "Filters" + the total active count + "Clear all" (only when something is active).
- Facet counts next to options (computed with an aggregation over the current filters except the facet's own).
- **Active filter chips** above the grid: **soft grey pills: no strong colors, never the primary red** (`#F6F6F7` fill, 1px `#E4E5E8` border, `#2A2D33` 13px text, grey `#8A8E96` × icon that darkens on hover, 30px tall, hover `#EDEEF0`, no press effect; the row opens/closes with the height animation) with an × icon ("Apple", "Size: M", "Storage: 256 GB", "4 stars & up", "$300 – $1,499", "Ships within 1 day"). "Clear all" is only in the filters' header, not here (owner, 2026-12-19). The chosen category is the first chip; removing it or "Clear all" goes back to all categories (owner, 2026-12-19). Attribute values carry the attribute name; brands and colors don't. Changing the category keeps brand and seller and drops attribute filters the new category doesn't have.
- **No results**: an empty-state box ("No products match these filters", "Clear all filters" button) replaces the grid.
- **Sort**: Best selling (default) · Newest · Most viewed · Top rated · Lowest price · Highest price · Biggest discount; **Most relevant** is added first, and is the default, only when there is a search query. Desktop: a "Sort by" row under the title (sort icon + label, then the options as **pills**: 34px tall, grey text, hover fill `#F6F6F7`; selected = soft red fill, red text and a faint red border, same weight, no layout shift), `role="radiogroup"`; the result count sits next to the page title ("2,184 products"). Phone: a bottom sheet titled "Sort by" with one 44px row per option (14px text, §14.4): a 36px round icon (Best selling: fire, Newest: sparkles, Most viewed: eye, Top rated: star, Lowest/Highest price: sort-up/down, Biggest discount: discount tag), the label and a red tick on the selected row (its icon circle turns soft red).
- **Phone**: under the title bar, two equal buttons: **Filters** (with the red active-count pill) and **Sort** (shows the current sort). Below them a scrolling chip row: the active chips, then quick add chips (On sale, Ships within 1 day, In stock only). Filters opens a **full-screen sheet** (× close, "Filters", "Clear all"; the same sections with 44px rows; a sticky red "Show N products" button at the bottom).
- Pagination: **automatic infinite scroll**, no "Load more" button: an `IntersectionObserver` sentinel ~600px before the end of the grid fetches the next cursor page (24 items) and shows a row of skeleton cards while it loads; "You've seen all N products" at the end; scroll position is restored on Back (TanStack `useInfiniteQuery` cache).
- Attribute filters apply to `specs` and, for variant axes, to products having **an in-stock variant** with that value. Variant, seller and availability filters must all hold for **one and the same offer** (a black M that ships within 1 day).
- A choice that would leave nothing is off, with a tooltip saying why. Brands and sellers are ordered by their products in the category and search alone, so another filter never reorders them.

### 4.18 Search

- Header search box: live suggestions (debounced 250 ms, min 2 chars) grouped as **Products** (image, title, price), **Categories**, **Brands**; keyboard navigable. Empty box shows the user's **recent searches** (localStorage, last 8, removable) and **trending searches** (top `SearchTerm` of the last 7 days) as chips with a trend icon, plus one promo **banner** (admin `Banner` with `placement: search`). Desktop (owner's search screenshot): focusing the header field **morphs it into a panel**: one white shape with a 28px radius (~600px wide, 12px from the window's top, 12px of padding) grows out of the field on all sides at once (a clip-path reveal, 0.45s ease-out; its content stays still), with the search input at its top (autofocused, the same placeholder as the field, a × close button), then recent searches, trending chips and the banner; the rest of the page dims (45% black, fade). Escape, ×, or a click on the dimmed page closes it with the reverse animation (0.38s) back into the field. The microphone and × sit close together, with round hover fills (owner, 2026-12-19); they grow in after the panel and shrink away as it closes (owner, 2026-12-20). What is still loading shows skeletons shaped like it, and the panel's height glides when its content changes (owner, 2026-12-20). The field never looks disabled while the page loads. The text stays in the field when the panel closes and is there when it opens again: phones keep an × beside it, on desktop it opens selected, to type over (owner, 2026-12-20). Reduced motion: no animation. Phone: a full-screen search screen that grows out of the field and closes back into it the same way; the search icon gives way to the back arrow.
- **Suggestions while typing** (approved 2026-12-15, boards `HeaderSearch`, `HeaderSearchNone`, `MobileHomeSearch`, `MobileHomeSearchNone`): **Products** rows (icon tile, title with the matched part in bold, price; Enter opens the row picked with the arrow keys, and only a picked row is lit; without one it searches; owner, 2026-12-20), **Categories** rows ("headphones in Audio" with a chevron: the categories the matching products are in, one named like the query first; it opens the results inside it), **Brands** of that name as chips, then "See all results for “q”". **No match**: "No matches for “q”" + one help line + the trending chips. Phones show the same inside the full-screen search.
- Enter / "See all results" → `/products?q=…`.
- **Voice search** (owner, 2026-12-19): a microphone button at the end of **every search field** (owner, 2026-12-20): the header and phone fields, closed and open (holding it on a closed one opens it, without the keyboard), the 404 page, the brands page, the brand filter and the delivery city. Those lists filter by the brand or city that was meant.
  - **Hold to talk** (owner, 2026-12-20): it listens while the button is held, **in the site's current language**, and the words fill the input as they are heard, numbers always as digits ("iPhone 18", never "iPhone eighteen"; owner, 2026-12-20); pauses don't end it. Letting go, anywhere, searches and opens `/products?q=…`. A quick tap only says to hold it. Space and Enter work the same way; a screen reader's click starts it and the next one searches. ×, Escape or typing drops it. Suggestions wait until all is said.
  - **One line under the input always says what is going on**: "Speak now, in English" · "Listening… Let go to search." · "Finding what you said…"; or why nothing came of it: tapped, not held · nothing heard · heard, but no words · words the shop has nothing for · microphone blocked (how to allow it) · no connection · not answering.
  - **The microphone's background and three small bars move with the voice**: by the loudness of the sound on computers and in Kurdish; on phones in the other languages with every heard word, because a phone gives the microphone to one listener at a time. Still under reduced motion.
  - Uses the browser's `SpeechRecognition` with `en-US`, `fa-IR`, `ar-IQ`: no sound reaches our server and nothing is stored (some browsers send the audio to their own speech service). Where the browser has no support, the button isn't shown.
  - **Kurdish** (`ckb`; owner, 2026-12-20): no browser is known to recognize `ckb-IQ`, so the browser records while the button is held (at most 30 s) and the server has Gemini write it down (`POST /search/voice`, §7.3), knowing the shop's brands and categories, about 4 s. So Kurdish words appear after letting go, not live. Nothing is stored; on the free tier Google may use the recordings. No quota, key or answer → "Voice search isn't answering" and typing still works.
  - **What was meant** (`GET /search/heard`, §7.3; owner, 2026-12-20): the browser's 5 best guesses are compared with the words of the products on offer **by sound**, so split ("air pods"), misspelled ("sumsung") and local-script names («آیفون», «ماك بوك», product names being Latin) find their product, and the guess the shop can answer wins. Numbers in words («هجده») and common other names («ساعت», "sneakers") are known too. When words are left over, **Gemini** is asked what was meant ("something to listen to music" → headphones), knowing the shop's brands, categories and 300 best sellers; its answer goes through the same matching, so it always finds something. At most 4.5 s and 30 times an hour per IP; after that, or without Gemini, it goes by sound alone and leaves such a word out, but never most of them: it rather says it has nothing than searches for something odd. On the free tier Google may use those words. If the server doesn't answer, the first guess is searched as heard.
  - Matching needs every word (below), so filler words ("I want", «می‌خوام») are dropped from the spoken text first; if nothing is left, the text is searched as heard. Product, category and brand names are searchable in all 4 locales, with English as the fallback.
  - The `Permissions-Policy` header must allow `microphone=(self)`.
- Matching: each query token must prefix-match a token of `searchText` (normalized: lowercase, Arabic/Persian letter variants unified (ي/ی, ك/ک, ة/ه), diacritics and digits normalized to ASCII). Relevance = title match > brand/category match, then sales.
- shortcut: token-prefix regex over `searchText`; fine for a demo catalog of a few thousand products; move to Atlas Search if the catalog grows.

### 4.19 Notifications

- **In-app**, plus the emails below (auth emails of §5 and the order email). Bell in the header with an unread badge and a dropdown (latest 5, "Mark all as read", "See all"); full page in Account → Notifications with tabs (All / Unread), filter by category, mark one/all read. New ones arrive live through Pusher with a toast: the notification's title and line, and a **View** action that opens Account → Notifications (owner, 2026-12-19).
- **Categories** (each with an on/off toggle in Account → Notification settings; off ⇒ not created at all):

| Category     | Examples                                                                                                                                                                                      |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `orders`     | order paid, shipment checking/sending/delivered/cancelled, order expired                                                                                                                      |
| `payments`   | wallet deposit succeeded/failed, refund to wallet                                                                                                                                             |
| `requests`   | your seller/admin request approved/rejected                                                                                                                                                   |
| `qa`         | your question or answer was approved or rejected, new approved answer to your question, someone answered a question you answered                                                              |
| `reviews`    | your review was approved, rejected (with the reason), hidden or shown again                                                                                                                   |
| `seller`     | new shipment, shipment delivered (earnings released), product approved/rejected, edit suggestion approved/rejected, withdrawal approved/rejected, new question on your product (sellers only) |
| `admin`      | new request, new product submission, new edit suggestion, new withdrawal, new review/question/answer (only useful with auto-process off), new report (admins only)                            |
| `promotions` | an announced discount code: platform codes (admin) or seller codes from stores you bought from (§4.14.1)                                                                                      |
| `security`   | a new sign-in to your account, password reset or changed, email changed, Google or Telegram connected or disconnected, your role changed by an admin (owner, 2026-12-19)                      |

- **Emails** (approved 2026-12-15, boards `Email`, `EmailPasswordReset`, `EmailConfirmChange`, `EmailOrderShipped`, `MobileEmail…`): one layout on a light grey page: a 560px white card (16px radius, hairline), the logo row, a display title, one lead line, then the content; a grey security tip on auth emails ("Vendora will never ask for your password or code by email, phone or chat."); a footer saying why it was sent, "Notification settings" (order emails) and "Vendora is a practice marketplace. No real money is charged." Phones: the card goes edge to edge and buttons go full width. Types:
  - **Sign-in code**: the 6 digits in boxes (3 + 3), "expires in 10 minutes and works once".
  - **Sign-up code**: the same email, worded for creating an account.
  - **You already have an account** (sign-up with a taken email): black "Sign in" button, no code.
  - **Reset password**: black "Set a new password" button, "works once, for 30 minutes", the plain link under it.
  - **Confirm new email** (sent to the new address): "Confirm email" button, same link rules.
  - **Email changed** (to the old address, once the change is confirmed; board `AuthEmailChanged` promises it): the new address and "Someone else may be using your account" if it wasn't them.
  - **Order on the way** (when a shipment goes to `sending`; skipped when the `orders` category is off): a 4-step progress bar, the shipment's items, order total, "Track your order".
  - Every link and the logo image come from `APP_URL` (never a hard-coded domain, §13.3); the sender is `MAIL_FROM`, the Gmail account that sends. Each email is in the language of the page that asked for it. Persian emails use the friendly tone (§4.20).

### 4.20 Languages and content translation

- UI locales: **en** (default), **fa** (Persian), **ar** (Arabic), **ckb** (Central Kurdish / Sorani, Iraqi Kurdistan). fa, ar, ckb are **RTL**.
- **Translation style** (owner, 2026-12-15): every string is as short as possible while keeping the same meaning, in all four locales. `ckb` follows the Sorani of the Kurdistan Region of Iraq (کوردیی هەرێمی کوردستانی عێراق): Arabic script and the region's vocabulary and spelling.
- UI strings live in the client's message files, **short** translations with the same meaning.
- **Persian tone is friendly** (owner rule 2026-12-15): `fa` text (UI, emails, notifications, toasts and the Gemini "Translate all" output) reads as warm, natural everyday Persian, never stiff, bureaucratic or a word-for-word copy of the English. Respectful «شما», no slang. The Gemini prompt for `fa` asks for this tone.
- **Language switcher**: header (desktop) shows the current language's flag + code; it opens a small menu, and a bottom sheet on phones, listing each language by its own name with a flag: English (US), فارسی (Iran), العربية (Iraq), کوردی (Kurdistan Region). The current one has a red tick. Flags are the **real flag images**, never redrawn: four SVG files in `client/public/flags/` (`us`, `ir`, `iq` from `flag-icons`, MIT; `kurdistan` from Wikimedia Commons, public domain), shown 22×16 with 3px corners and `object-fit: cover`. The desktop menu is compact (owner, 2026-12-19): 152px wide, 36px rows, 13px names, no heading.
- **Catalog content** (product title/description, category, brand, attribute names/options, store description, banners) is `L10n`. Forms show the **English fields only** by default, plus a **"Translate all"** button: the server calls **Gemini** (free tier) once with every English field and returns fa/ar/ckb; the form then shows the translations in locale tabs for review and editing before saving.
- Missing locales fall back to English everywhere.
- Gemini quota exhausted or error → `503 TRANSLATION_UNAVAILABLE`; the form says "Translation is busy, try later" and the fields stay editable by hand. Rate limit: 20 translations / hour per user.
- User-generated text (reviews, Q&A, notes) is shown as written.

### 4.21 Home page and storefront features

> **Status (2026-12-12): the home page design, desktop and phone, is approved by the owner** (design canvas `Main` and `Phone · Home`). It is the reference for the remaining page redesigns.

- **Home** (top to bottom, kept short so it never feels crowded): hero banner carousel with its two side cards (below), then right under the hero two strips (owner's brands/categories screenshot):
  - Both strips are **sliders** with the same title row: `[Title ............ ‹ • ━ • › | See all ›]`: the title on the start side; on the end side a compact control (rounded chevrons, Hugeicons ArrowLeft01/ArrowRight01 at 18px in a 32px hit area, greyed at the ends; one dot per position, the current one a dark pill, dots clickable), a short divider and "See all ›". The track slides smoothly (~0.5s ease-out, instant with reduced motion). Phones: sideways snap rows, no control.
  - **Featured brands**: plain, no card, border or shadow, just the row of names on the white page; 8 brand names visible at a time out of up to 16, muted until hover (slight lift). Names in the display font, no logos (§18.3); admin picks and orders them (`Brand.featuredOrder`).
  - **Shop by category**: the main categories (Electronics, Fashion, Home…; owner, 2026-12-19), "See all" → `/categories` (Shop by department: → `/products`), 6 visible, each a low outlined box (64px, 16px radius) with the category's transparent photo standing in it and rising above its top edge; under it a small dot + the name, and a light-red chip "N products". Hover/focus (smooth, ~0.3–0.4s ease-out, off with reduced motion): the box border turns red with a faint red tint and soft shadow, the photo lifts ~10px and grows 6% with a soft drop shadow, the dot stretches into a red dash, the name turns red and the count chip fills solid red.
  - **The hero's side cards**: stacked beside it, together as tall as the hero (§14.6): a red **Wallet** card (icon tile, title + one line, live balance in big tabular digits, white "Top up" button; signed out: "Sign in to use your wallet" + "Sign in" button) and a white **Shipping** card (icon tile, "Free shipping over $X" + one line, a progress bar toward the free-shipping threshold with "$N to go", and an "Add items under $N" link. Free shipping counts **per store** (§4.11), so with items from several stores the card follows the store that is nearest to it, by name (phones: only the amounts), and the link opens that store's products; N in the link is what is left, rounded up to $5. Empty cart: "Start shopping"; every shipment free: "Free shipping unlocked") · **Flash deals** band (offers with an active sale ending within 7 days, sorted by discount, each with a live countdown to `saleEndsAt`). Layout (owner's screenshot): a **full-width** red band (edge to edge) whose **top and bottom edges both curve downward**: the top edge sags down in the middle and the bottom edge dips down in the middle, sides higher (one SVG path with smooth cubic curves, ~44px curve depth, stretched to the width; the band is ~400px tall and the content has ~76px space above it inside the band and ~32px below the cards); the content inside keeps the page width; on the start side a title column (no illustration; the band stays plain red) with "Flash deals" in the display font (white, large), the **countdown in days/hours/minutes/seconds** to the first of the shown deals to end (that deal then leaves and the next one takes its place) under it (4 white 38px boxes with bold red tabular digits, a tiny label under each: days, hrs, min, sec; colons between; `role="timer"`; when under a day the days box shows 00), and a white pill "See all ›" → `/deals` (hover: light-red fill and a 1px lift, **never an underline**); on the end side one white strip of **4 joined product cards** (hairline dividers, 16px radius, soft shadow) that sits on the band and **overhangs its bottom edge**, so the lower part of the cards rests on the white page; phones: a horizontal scroller on the same full-width curved band · then **category cards** ("Shop by department", placed after Flash deals) (Amazon-style: each top category is a card with its name, "Explore ›" on the end side of its title row, then a 2×2 grid of exactly 4 popular subcategories, each tile showing the **transparent photo of the newest in-stock product in that subcategory** (not an icon; §14.8) on white, with the subcategory's short label under it (a department with too few subcategories shows the level below them; with three, the fourth tile is "All {department}"; with fewer, it has no card); 4 cards visible at a time, all the same height, §14.6; when there are more than 4 departments the section is a **slider** with the same title row as the brands/categories sliders (`Shop by department ... ‹ • ━ • › | See all ›`); on phones a horizontal scroller of the same department cards, ~270px wide, product photos in the tiles) · **Recently viewed** (signed in, hidden when empty; the newest 5 joined in one strip, phones and tablets a scroller of up to 10; "See all ›" → Recent visits) · **Best sellers** (5 joined cards; pills in the title row switch between All and the first 4 main categories, none on phones; "See all ›" opens that list sorted by sales) · **Popular stores** (approved 2026-12-14): a slider of 5 store cards (§12.10) with the same title row and "See all ›" → `/stores`.
  - **Phone home uses the same sections, in the same order and style** (§14.4): dark hero · Wallet + Shipping cards side by side (2 columns, compact) · Featured brands (horizontal scroller of names, display font, muted) · Shop by category (scroller of 88px tiles: outlined box with the photo rising above it, dot + name, red "N products" chip) · Flash deals (the same full-width curved red band scaled to the phone; **one header line**: title · a simplified timer, one translucent-white pill with a clock icon and `2d 04:12:37` · white "See all ›" pill on the end side; then a scroller of joined cards that overhangs the band) · Shop by department (scroller of ~272px cards, so the next card peeks in) · Best sellers (2-column grid sharing one hairline) · Popular stores (scroller of 252px store cards, before the footer). Section title rows on phones: title + "See all ›" (no arrows or dots; swipe instead).
- **Mega menu** (like image 1): top-level categories on the side, hovering shows subcategory columns, brands of that category and an "All products in X" link.
- **Stores**: the index `/stores` and the public store page `/stores/[slug]`, §12.10.
- **Compare** (approved 2026-12-14, §12.12): the "Compare" toggle on cards and the product page's action rail adds to a compare tray (localStorage, **same leaf category**; adding another category asks to replace). At most **4 products on desktop, 3 on phones (2 under 360px wide)**; the limit is never explained in the UI (no "up to N" notes), the add control just disappears when full. On cards the toggle is an icon under the heart (owner, 2026-12-21: the `ProductCard` board has none); phones have the tray too, without its texts, above the tab bar or the buy bar (5F). `/compare` without `ids` shows what is in the tray. `/compare?ids=…` shows the products, a row per attribute grouped like the spec table, an "Only show differences" switch, **Best** marks and a closing buyer verdict.
- **Brands** (approved 2026-12-14, §12.13): `/brands` lists **only brands with at least one live product** (an active offer), never a world list; `/brands/[slug]` is the brand page.
- **Price history**: product page tab/chart of the daily lowest price for the selected variant over 30/90/180 days.

### 4.22 Addresses and map picker

- Account → Addresses: list cards, add/edit dialog with a **Leaflet + OpenStreetMap** map (worldwide). The user drags a pin or searches a place (Nominatim search); reverse-geocoding fills country/city/line1, which stay editable. "Use my location" via the browser Geolocation API.
- Nominatim usage policy: max 1 request/s, a descriptive `User-Agent`/`Referer`. The client calls Nominatim **through the server** (`GET /geo/search`, `GET /geo/reverse`) so we control rate limits and caching (Mongo TTL cache, 1 day). All server instances share one queue of one request per second; a caller who would wait over 4 seconds gets `MAP_UNAVAILABLE` and can type the address by hand.
- The policy also forbids search-as-you-type, so a search runs only on Enter or the search button.

### 4.23 Become a partner page (become seller / admin)

- Account → **Become a partner** (`/account/partner`; renamed from "Requests" by the owner, 2026-12-19): two cards. Only this page's name changed: the data is still a Request (§3.14), and the admin queue is still called Requests.
  - **Become a seller**: a form in a dialog (full-screen sheet on phones): store name, description, business type (Individual / Company), contact email/phone, country/city/address, logo (optional; joins with the uploads in 8L) → `pending`. There is **no store-link field**: the slug is made from the store name (lowercase, non-alphanumerics → `-`) and shown live under the name as "Your store link: vendora.app/stores/<slug>" (the store page route); the server makes it unique.
  - **Become an admin**: one button (confirm dialog) → `pending`.
- Each card shows its current state live (Pusher): pending ("An admin is reviewing it. We will notify you either way.", no countdown, §4.13), approved (with "Open seller panel" / "Open admin panel"), rejected with reason and "Request again". The user can cancel a pending request.
- On approval: seller → Store created (`active`), `User.storeId` set; admin → `role: admin`. The client refetches `me`, so the new panel appears in the menu without a reload. A notification is created either way.
- Sellers see a **Your store** card in place of Become a seller (owner, 2026-12-22): the store's status (Open / Suspended, with its link `vendora.app/stores/<slug>`), "Open seller panel" and **Close store**. Close store opens a confirm (red `destructive` button, "This can't be undone") and sends a `close_store` request → `pending` (badge "Closing", the same waiting text, cancel while pending); an admin approves or rejects it with a reason (§12.8 Requests), and auto-process approves it like the others (§4.13). A rejection shows its reason and Close store again.
- **On approval of `close_store`** the store and everything that is only its own are **deleted from the site**: the Store, its offers (and their price history), its discount codes, its store likes, and every product it created that no other store sells (with its variants, reviews, questions and answers, and list/visit entries). Orders, shipments and ledger entries stay as history under the store name they were placed with. `User.storeId` is unset, so the person sees Become a seller again; a notification is sent either way. Approval is refused (`409 STORE_BUSY`, shown to the admin) while the store has a shipment not yet `delivered` or `cancelled`; auto-process skips it until then. Open questions for the owner: what happens to the store's remaining available balance (proposal: paid out as a simulated withdrawal on approval).
- Admins see the page with the admin card done.

### 4.24 Seller withdrawals

- Seller panel → Earnings: pending, available, lifetime net, commission paid; ledger list; **Withdraw** dialog (amount ≤ available, min $10; bank holder + IBAN, remembered). Creates a Withdrawal (`pending`) and moves the amount out of `available` immediately (reserved); reject → returned (`withdrawal_reversed`). Approve → done (nothing leaves the system: simulated).

### 4.25 Admin finance

- Dashboard and Finance pages show: GMV, platform revenue (commissions + Vendora sales + shipping − platform discounts), commissions by store, pending seller balances, withdrawals, wallet deposits. Charts by day/week/month.
- `admin_adjustment` ledger entries: an admin can credit/debit a user wallet or store balance with a required note (audit logged).

---

## 5. Authentication

**Port inventory-app's auth as-is** (its PRD §5 and `server/src/modules/auth`, client `modules/auth`). Summary and the differences:

- Cookie auth: short JWT access token (15 min, HttpOnly), opaque refresh token with **rotation + reuse detection** (7 d sliding, 30 d absolute), signed double-submit **CSRF** token, sessions per device (ADR 0004 of inventory-app).
- **Email + password** sign-in is two steps: password, then a **6-digit Sign-in code** emailed (10 min, 5 tries, resend after 60 s, max 3). Sign-up also confirms with a code; no User exists until the code is confirmed; no email enumeration.
- **Google** (Authorization Code + PKCE, server-side, redirect URI on the client domain through the `/api` rewrite). New Google users are created with role `user`; an existing account with the same email is linked. No code step. Any failure lands on `/login` with an error toast, in the language they left.
- **Telegram** (Telegram's current login library opened from our own button; the server checks the ID token it returns: Telegram's signature, our bot's id, at most 5 min old; ADR 0002, not inventory-app's legacy widget). Works only for accounts that connected Telegram in Profile. No code step.
- **Forgot / reset password** (30-min single-use link, revokes all sessions), **email change** with verification link, **sessions list**, sign out / sign out everywhere, rate limits (Mongo fixed window) — all as in inventory-app.
- **Differences**:
  - No invites (no `invited` status, no invite endpoints). Roles come from a Request (§4.23) or an admin changing a role.
  - **Password policy** (every new password): 8–128 characters with at least one letter and one number (any script), not the account's email, not a common password. Not inventory-app's uppercase + symbol rule: the form's hint (§12.9) is the whole rule.
  - Sign-up and sign-in codes have separate per-email limits, and a new sign-up ends the earlier one whether or not the email is taken, so neither shows that an account exists or gets in its owner's way.
  - No supplier checks; instead `authenticate` loads `storeId` and the store status for seller routes.
  - JWT `iss` = `vendora-api`, `aud` = `vendora-app`.
  - Post-login default redirect: `returnTo` or `/` (storefront), not a dashboard.
  - Auth pages are localized and RTL-aware.
  - Seed admin from `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` with the same production refusal for defaults.

## 6. Security

Inventory-app §6 checklist applies (helmet, strict Zod validation on every input with unknown keys rejected, Origin + CSRF on state changes, rate limits, argon2id, no secrets in logs, image re-encoding to WebP with metadata stripped, upload limits 5 MB × 10, CSP). Additions:

- **Webhooks** (`POST /api/v1/webhooks/mockgateway`): compare the `X-API-Key` header with `MOCKGATEWAY_WEBHOOK_SECRET` in constant time (a password of ours that MockGateway sends with every webhook; its own signing secret is only shown in its setup wizard, 2026-12-19); reject missing/wrong (`401`); store the event id in `WebhookEvent` and ignore repeats; re-read the PaymentIntent from MockGateway before applying (never trust amounts from the body); the amount must equal the order total / deposit amount.
- **QStash callbacks** (`POST /api/v1/internal/jobs/*`): verify the `Upstash-Signature` JWT with the current/next signing keys; no cookies, no CSRF; reject otherwise (`401`).
- **Pusher auth** (`POST /api/v1/realtime/auth`): signed-in only; a user may subscribe only to `private-user-<ownId>`, `private-store-<ownStoreId>`, and `private-admins` when admin (§8.1).
- **Money**: every balance/stock change runs in a MongoDB transaction with conditional updates; idempotency keys on `POST /checkout`, `POST /wallet/deposits`, `POST /seller/withdrawals` (`Idempotency-Key` header, as in inventory-app §4.4).
- **Seller scoping** enforced in services, not only routes (§2.3). Admin-only routes behind `requireAdmin`.
- **User-generated text** is rendered as text (no HTML). Product descriptions use a tiny Markdown subset rendered with a sanitizer.
- **Gemini** key server-side only; translate endpoint requires a signed-in seller or admin and is rate-limited.
- **Nominatim** calls proxied and cached server-side (§4.22).

---

## 7. API contract

### 7.1 Conventions

Same as inventory-app §7.1:

- Base path **`/api/v1`**, JSON (image uploads: `multipart/form-data`).
- Success `{ data }`; lists `{ data: [...], meta: { page, limit, total, totalPages } }` or cursor lists `{ data, meta: { nextCursor } }` for infinite scroll.
- Error `{ error: { code, message, details?, requestId } }`; validation `422 VALIDATION_ERROR` with `details.fields`.
- `?page&limit` (max 100) or `?cursor&limit`; `?sort=` against an allowlist. **Panel tables** (account, seller, admin lists shown as tables, §14.6) use `?page&limit` (default 20) so the client can show page numbers; their endpoints accept `page` next to `cursor` (additive). Infinite-scroll storefront lists keep `cursor`.
- Money integer cents, dates ISO 8601 UTC.
- **Locale**: the client sends `Accept-Language: <locale>`. Public catalog endpoints return `L10n` fields **already resolved** to that locale (with `en` fallback) as plain strings. Edit endpoints (seller/admin forms) return and accept the full `L10n` objects.
- Additive-only changes to `/api/v1` (inventory-app §7.5).

### 7.2 Error codes (non-exhaustive)

Auth codes from inventory-app, plus: `CART_CHANGED`, `OUT_OF_STOCK`, `INSUFFICIENT_FUNDS`, `ORDER_NOT_PAYABLE`, `ORDER_EXPIRED`, `SHIPMENT_NOT_CANCELLABLE`, `INVALID_TRANSITION`, `TRACKING_REQUIRED`, `ALREADY_ANNOUNCED`, `NO_PASSWORD`, `CODE_NOT_FOUND`, `CODE_EXPIRED`, `CODE_NOT_STARTED`, `CODE_USED_UP`, `CODE_USER_LIMIT`, `CODE_MIN_SUBTOTAL`, `CODE_NO_ELIGIBLE_ITEMS`, `DUPLICATE_OFFER`, `PRODUCT_NOT_APPROVED`, `IDENTITY_FIELD_LOCKED`, `REQUEST_PENDING`, `ALREADY_SELLER`, `ALREADY_ADMIN`, `LAST_ADMIN`, `STORE_SUSPENDED`, `TRANSLATION_UNAVAILABLE`, `VOICE_UNAVAILABLE`, `PAYMENT_PROVIDER_ERROR`, `WEBHOOK_INVALID`, `MAP_UNAVAILABLE`, `IMAGE_NOT_TRANSPARENT`, `POSSIBLE_DUPLICATE`.

### 7.3 Endpoints

The detailed request/response shapes are written into this section **step by step** as each phase is built (the step's PR updates §7 first). The surface:

**Health**: `GET /health` → `{ data: { api: "up", db: "up" | "down", apiVersion, commit } }`; `200` when `db` is up, `503` when down; `Cache-Control: no-store`; `commit` is `VERCEL_GIT_COMMIT_SHA` or `"local"`.

**Auth & me** (as inventory-app, minus invites): `POST /auth/signup|login|code/verify|code/resend|logout|logout-all|refresh|forgot-password|reset-password|reset-password/check|verify-email|telegram`, `GET /auth/code|csrf|google|google/callback|google/link`, `GET|PATCH /me`, `GET /me/security`, `PATCH /me/password`, `POST /me/email`, `GET /me/sessions`, `DELETE /me/sessions/:id`, `POST|DELETE /me/telegram`, `DELETE /me/google`; the photo goes through `POST /uploads/images?kind=avatar` (8L).

Built in 1A (password sign-in):

- `User` = `{ id, name, email, role, storeId, avatarUrl, locale, createdAt }`; `storeId` and `avatarUrl` may be `null`; `createdAt` (8B) is when they signed up.
- `Challenge` = `{ purpose: "sign_in", email, codeExpiresAt, resendAvailableAt, attemptsLeft, resendsLeft }`, the pending Sign-in code. It's tied to the browser by the HttpOnly `code_challenge` cookie, which lasts 30 minutes.
- `POST /auth/login { email, password }` → `202 { data: { challenge } }` and the code email, in the page's language (`Accept-Language`). `401 INVALID_CREDENTIALS` for a wrong email, a wrong password or an inactive account alike; `502 EMAIL_FAILED` when the email can't be sent.
- `GET /auth/code` → `{ data: { challenge } }`, or `404` when there is none.
- `POST /auth/code/verify { code }` → `{ data: { user } }` and the session cookies; saves the page's language on the user. `401 CODE_INVALID` (`details.attemptsLeft`); `401 CODE_EXPIRED` when the code is too old or its tries ran out.
- `POST /auth/code/resend` → `202 { data: { challenge } }`; `429 RATE_LIMITED` before `resendAvailableAt` or after the last resend.
- `POST /auth/refresh`, `GET /auth/csrf`, `POST /auth/logout` → `204`. `GET /me` → `{ data: { user } }`.
- Every limit answers `429 RATE_LIMITED` with `Retry-After` in seconds.

Built in 1B (sign-up):

- `Challenge.purpose` is `"sign_in"` or `"sign_up"`.
- `POST /auth/signup { name, email, password }` → `202 { data: { challenge } }` and the sign-up code email. The answer is the same when the email has an account: its owner gets a notice instead of a code, and that challenge can never be confirmed. `422 VALIDATION_ERROR` for a bad name, email or password (policy in §5); `502 EMAIL_FAILED` as for login. Limits: 3 an hour per email, 10 an hour per IP.
- `POST /auth/code/verify` on a `sign_up` challenge creates the User (role `user`, email verified) and signs them in; `401 CODE_EXPIRED` if the email got an account meanwhile.

Built in 1C (Google and Telegram):

- `GET /auth/google?returnTo&locale` → `302` to Google. A page navigation, not a fetch; sets the signed HttpOnly `oauth_google` cookie (10 minutes).
- `GET /auth/google/callback` → the session cookies and `302` to `returnTo` in that `locale`, which is saved on the user. Every failure, the rate limit included, is a `302` to `/login?error=oauth_failed` (with `returnTo`). Limit: 20 per 15 minutes per IP, both routes together.
- `POST /auth/telegram { idToken }` → `{ data: { user } }` and the session cookies; saves the page's language on the user. `401 TELEGRAM_NOT_LINKED` when no account connected this Telegram; `401 TELEGRAM_AUTH_FAILED` for a bad or old token or an inactive account. Counts towards the login limit per IP.

Built in 1D (forgot and reset password):

- `POST /auth/forgot-password { email }` → always `202`, with no body: the lookup and the email happen after the answer, so neither it nor its timing shows whether the account exists. An active account gets a link to `/reset-password?token=…` in the page's language; a newer link replaces the older one. Limits: 3 an hour per email, 10 an hour per IP.
- `POST /auth/reset-password/check { token }` → `{ data: { email } }`, whose password the link sets, so the page can show **Link expired** on arrival. Checking doesn't use the link up.
- `POST /auth/reset-password { token, password }` → `204`: sets the password, marks the email verified, revokes every Session and clears this browser's cookies. `422 VALIDATION_ERROR` for a password the policy refuses (the link stays usable).
- Both answer `404 TOKEN_INVALID_OR_EXPIRED` alike for an unknown, used, replaced or expired link, or an account that can't sign in. Limit: 20 per 15 minutes per IP, both together.

Built in 2A (language on the profile):

- `PATCH /me { locale }` → `{ data: { user } }`: saves the interface language (`en`, `fa`, `ar` or `ckb`). `422 VALIDATION_ERROR` for anything else.

Built in 8L (profile and security; each change sends its `security` notification, §4.19: `password.changed`, `email.changed { email }`, `account.connected|disconnected { provider }`):

- `PATCH /me { name?, locale?, avatarUrl? }` (at least one) → `{ data: { user } }`. `name` 2–80 characters; `avatarUrl` is a URL `POST /uploads/images` answered, or `null` to remove the photo; any other URL is `422`.
- `POST /uploads/images?kind=avatar` (signed in; `multipart/form-data`, one `file`) → `201 { data: { url } }`: a JPEG, PNG or WebP up to 5 MB, decided from its bytes, re-encoded to a 512px square WebP without metadata. `415 UNSUPPORTED_MEDIA`, `413 PAYLOAD_TOO_LARGE`; 30 an hour per user. The seller and admin kinds join with their tasks.
- `GET /me/security` → `{ data: { hasPassword, emailChange: { email, expiresAt } | null, google, telegram: { username } | null } }`.
- `PATCH /me/password { currentPassword, newPassword }` → `204`; every other Session ends, this one stays. `422` on `currentPassword` (wrong) or `newPassword` (policy of §5, or the same password); `409 NO_PASSWORD` for an account made with Google (it sets one through "Forgot password"); 5 per 15 minutes per user.
- `POST /me/email { newEmail }` → `202 { data: { emailChange } }`: a 30-minute link to `/confirm-email?token=…` goes to the new address, in the page's language; a newer request kills the older link. `422` for the current address, `409 EMAIL_TAKEN`, `502 EMAIL_FAILED`; 5 an hour per user.
- `POST /auth/verify-email { token }` (anonymous, any browser) → `{ data: { email } }`: the new address becomes the account's email, verified; reset links stop working and the old address gets the **Email changed** note. `404 TOKEN_INVALID_OR_EXPIRED`, `409 EMAIL_TAKEN` (taken meanwhile); counted with the reset limit.
- `GET /me/sessions` → `{ data: { id, device, createdAt, lastUsedAt, current }[] }`, live ones, most recently used first. `DELETE /me/sessions/:id` → `204` (this device's cookies go too); `404` for another person's or an ended one. `POST /auth/logout-all` → `204`: every Session but this one.
- `GET /auth/google/link?locale` (signed in, a page navigation) → Google, then back to `/account/profile?google=connected`, or `?google=failed` when that Google account belongs to someone else. No new Session.
- `POST /me/telegram { idToken }` → `204` (`409 TELEGRAM_ALREADY_LINKED`). `DELETE /me/google`, `DELETE /me/telegram` → `204`, always allowed: every account can still sign in with its email.

Built in 2B (notifications and realtime):

- `Notification` = `{ id, category, type, params, link, readAt, createdAt }`. `category` is one of §4.19; `type` names the client's text (`notifications.types.<type>`, §3.19) and `params` its values; `link` is a path in the client without the locale; `readAt` is `null` while unread.
- `GET /notifications?unread=1&category&page&cursor&limit` → `{ data: Notification[], meta: { nextCursor, page, limit, total, totalPages } }`, newest first, `limit` 1–100 (default 20); `category` is one of §4.19, `page` (default 1) pages by number and is ignored with `cursor`; `total` counts every match (8J).
- `GET /notifications/settings` → `{ data: { [category]: boolean } }`, every category of §4.19. `PUT /notifications/settings { [category]?: boolean }` (at least one) changes only the categories named and answers the same shape. Off ⇒ new notifications of that category aren't created (8J).
- `GET /notifications/unread-count` → `{ data: { count } }`.
- `POST /notifications/:id/read` (again is fine; `404` for someone else's) and `POST /notifications/read-all` → `204`.
- `POST /realtime/auth { socketId, channel }` → `{ data: { auth } }`, Pusher's signature for one private channel (§8.1); `403 FORBIDDEN` for a channel that isn't the caller's. Needs the session and the CSRF token like any other call.

Built in 2C (Deliver to):

- `Address` = `{ id, label, recipientName, phone, country, city, line1, line2, postalCode, location: { lat, lng }, isDefault }`; `country` is ISO-2, `line2` and `postalCode` may be `null`.
- `GET /addresses` → `{ data: Address[] }`, the caller's own: the default first, then the oldest. Not paged (at most 10). Create and edit are in 7B below.
- `DELETE /addresses/:id` (8H) → `204`. Deleting the default passes it to the oldest one left. Orders keep their own copy of the address. Undo in the client adds the same address again with `POST`.
- `POST /addresses/:id/default` (8H) → `{ data: Address }`; it takes the default from the old one. Already the default → no change.
- Both → `404` for someone else's.
- `GET /geo/cities` (public) → `{ data: { id, name, country }[] }`, the cities a guest can pick, most likely first, with both names in the page's language (`Accept-Language`). `id` is the English slug (`erbil`).

Built in 2D (categories):

- `Category` = `{ slug, name, shortName, icon, image, productCount, children: Category[] }`, in the page's language; `shortName` falls back to `name`, `icon` is a Hugeicons name or `null`, `image` is the category's own photo, or its newest live product's, or `null` (added in 2F). `productCount` counts the approved products with an active offer, here and below.
- `GET /categories` (public) → `{ data: Category[] }`, the top categories in menu order, each also with `maxDiscount` (percent off in its biggest sale running now, `0` without one) and `brands: { slug, name }[]` (those with live products there, most products first, at most 8). Inactive categories are left out with everything below them. Cached by the CDN for 60 seconds per language.

Built in 3A (home, top half):

- `ProductCard` = `{ id, slug, title, image, brand: { slug, name } | null, category: { slug, name } (5F: its leaf), rating: { avg, count }, colors: { options: { label, hex }[], more }, price, oldPrice, discountPct, stock }`, in the page's language: one offer of the product. `price` is the effective price, `oldPrice` the price without the sale (`null` when not on sale); `colors` has only those in stock (the first 4, and how many `more`).
- `GET /home` (public) → `{ data: { banners, categories, departments, deals, freeShippingOver } }`, cached like `GET /categories`. 3B adds its rows as new fields.
  - `banners: { id, title, image, link }[]`: the active `home` banners in order.
  - `categories: { slug, name, image, productCount }[]`: the main (top) categories with stock, in menu order, with their short names.
  - `departments: { slug, name, tiles: { slug, name, image }[] }[]`: always 4 tiles (§4.21).
  - `deals`: up to 8 `ProductCard`s with `saleEndsAt` and `soldPct` (0–99, `saleSold` of `saleSold` + what is left): sales ending within 7 days, the biggest discount first, one per product. `dealsEndAt` (4E): when the first of **all** the deals ends, also one that isn't among the 8, or `null`.
  - `freeShippingOver`: cents, or `null` when shipping is never free.
- `GET /uploads/:file` (public, local storage driver): the stored WebP, cached for good.

Built in 3B (home, bottom half):

- A `ProductCard` outside the deals shows the product's buy-box offer (§4.3) over all its variants. Nothing in stock: `stock` and `price` are `0`.
- `GET /home` also returns:
  - `brands: { slug, name }[]`: the featured brands with a product in stock, in `featuredOrder`, at most 16.
  - `bestSellers: { category: { slug, name } | null, products: ProductCard[] }[]`: the most sold products in stock, always 5 each: first the whole shop (`category: null`), then the first 4 main categories that can fill a row.
  - `stores: StoreCard[]`: the 10 active stores with the most sales.
- `StoreCard` = `{ slug, name, isPlatform, logo, description, city, country, rating: { avg, count }, salesCount, productCount, likes }`, in the page's language; `logo` and `description` may be `null`.
- `GET /visits` → `{ data: (ProductCard & { visitedAt })[] }`, the caller's own, the newest first. Not paged (at most 20).
- `POST /visits { productId }` → `204`: records a visit; a repeat moves it to the front. `404` for a product that isn't approved.
- `DELETE /visits/:productId` (8G) → `204`: removes one; one that isn't there is still `204`.
- `DELETE /visits` (8G) → `204`: clears all of the caller's.

Built in 4A (product list):

- `GET /products?category&brand&q&sort&cursor` (public) → `{ data: ProductCard[], meta: { nextCursor, total } }`, 24 per page, cached like `GET /categories`. Approved products with an active offer, as `productCount` counts them; `total` counts the whole list.
  - `category`: one slug, with everything below it. An unknown slug is an empty list.
  - `q` (up to 100 characters): §4.18 matching.
  - `sort`: `relevance` (the default with `q`, ignored without) · `best-selling` (the default) · `newest` · `most-viewed` · `top-rated` · `lowest-price` · `highest-price` · `biggest-discount`. Price and discount are those on the card, now. Sold-out products come last in every sort.
  - `nextCursor` is opaque and belongs to its `sort`; `null` on the last page. `422 VALIDATION_ERROR` for anything malformed.

Built in 4B (filters), all on `GET /products`:

- `brand`, `seller`: slugs, comma-separated (any of them). `price_min`, `price_max`: cents, the card's price now; sold-out products have none. `rating`: `4` or `3` and up. `discount_min`: `1` (on sale), `10`, `25` or `50`. `in_stock=1`, `ships_within=1`, `warranty=1`.
- `attr.<key>=v1,v2` (any of them; `1` for a boolean) and `attr.<key>_min`, `attr.<key>_max` for numbers. Only the attributes of the deepest category all results share count (§4.17); the others, and unknown options, are ignored.
- `facets=1` adds `meta.facets`, in the page's language. Each count follows every filter except the facet's own:
  - `category: { path: { slug, name, count }[], options: { slug, name, icon, count, hasChildren }[] }`: the level to show and the way down to it; on a leaf, its siblings with itself.
  - `brands: { slug, name, count }[]`, `sellers: { slug, name, isPlatform, count }[]` (Vendora first).
  - `price: { min, max }` in cents, or `null` with nothing in stock.
  - `attributes`, in the order of §4.17, each `{ key, name, type }` with `options: { value, label, hex, count }[]` (`select`, `multiselect`, `color`), `unit, min, max` (`number`) or `count` (`boolean`).
  - `rating: { "4", "3" }`, `discount: { "1", "10", "25", "50" }`, `inStock`, `shipsWithin`, `warranty`: how many products each would leave.

Built in 4C (search), public; the two `GET /search/…` are cached like `GET /categories`:

- `GET /search/suggest?q` (2–100 characters) → `{ data: { products, categories, brands } }`, in the page's language, matched as `GET /products?q` (§4.18):
  - `products: { id, slug, title, image, price }[]`: its first 4 results; `price` is `null` when sold out.
  - `categories: { slug, name, parent }[]`: at most 3, the one named like the query first, then those with the most matching products. `parent` is the name of the category above, or `null`.
  - `brands: { slug, name, productCount }[]`: at most 4, only brands of that name.
- `GET /search/trending` → `{ data: { terms, banner } }`: the 6 most searched terms of the last 7 days, and the first active `search` banner (`{ id, title, image, link }`) or `null`.
- `GET /search/heard?q=…&q=…` (voice search, §4.18): 1–5 guesses of what was said, the likeliest first, each at most 100 characters; `in=brands` or `in=stores` searches those instead of the products → `{ data: { text } }`: the words to search for, which find at least one product, or `null` when the shop has nothing like it.
- `POST /search/voice` (Kurdish voice search, §4.18; no sign-in or CSRF token, 20 an hour per IP): the recording itself as the body (`audio/webm`, `audio/mp4` or `audio/ogg`, at most 1 MB, else `415 UNSUPPORTED_MEDIA` / `413`) → `{ data: { text } }`, `""` when nothing was said. Not cached or stored. `503 VOICE_UNAVAILABLE` when Gemini can't answer.
- `GET /products?q` counts the search in `SearchTerm` when it found something, on the first page without filters or another sort.

Built in 4E (flash deals):

- `GET /deals` (public) → `{ data: (ProductCard & { saleEndsAt, soldPct })[], meta: { nextCursor, total, deals } }`, 24 per page: offers in stock on a running sale that ends within 7 days, one per product (its biggest discount), as the home page's `deals`.
  - `sort`: `biggest-discount` (the default) · `ending-soon` · `best-selling` · `lowest-price` · `newest`.
  - The filters and `facets=1` of `GET /products` (4B), without `q`; they look only at the offers with a deal.
  - `meta.deals: { total, maxDiscountPct, nextEndsAt }` is about every deal, whatever the filters; `nextEndsAt` is `null` without any.
  - Cached like `GET /categories`, but never longer than until `nextEndsAt`.

Built in 6A (stores list):

- `GET /stores` (public) → `{ data: StoreCard[], meta: { nextCursor, total } }`, 24 per page, cached like `GET /categories`: the active stores that sell something.
  - `sort`: `popular` (sales, the default) · `liked` · `rating` (then the number of ratings) · `products` · `newest`. `nextCursor` as in 4A.
  - `q` (up to 100 characters): every word is somewhere in the name.
  - `cat`: top category slugs, `country`: ISO-2 codes, `type`: `official` (Vendora), `company`, `individual`; comma-separated (any of them). `rating`: `4.5` or `4` and up, compared as the card shows it (one decimal). `deals=1`: an active offer is on sale right now. `fast1d=1`: `stats.shipsInDays ≤ 1`.
  - `facets=1` adds `meta.facets: { categories: { slug, name, count }[], countries: { code, name, count }[], rating: { "4.5", "4" }, type: { official, company, individual }, deals, fast1d }`, in the page's language. Each count follows every filter except the facet's own; countries with the most stores come first, whatever the filters.

Built in 7B (checkout address):

- `POST /addresses` → `201 { data: Address }` and `PATCH /addresses/:id` → `{ data: Address }`. Both take the whole address: `{ label, recipientName, phone, country, city, line1, line2?, postalCode?, location: { lat, lng }, isDefault }`, `phone` as E.164; an optional field left out is cleared. `isDefault: true` takes the default from the old one. `409 CONFLICT` at 10 addresses, `404` for someone else's.
- `GET /geo/countries` (public) → `{ data: { code, name }[] }`, every ISO-2 country, named and sorted in the page's language.
- `GET /geo/search?q` (2–200 characters) → `{ data: Place[] }`, at most 5; `GET /geo/reverse?lat&lng` → `{ data: Place | null }`. `Place` = `{ name, country, city, line1, postalCode, location }`, where `city`, `line1` and `postalCode` may be `null`. Both need a session; 30 a minute per user; `503 MAP_UNAVAILABLE` when the map service is down or busy (§4.22).

**Catalog (public)**

- `GET /categories` (the whole tree: menu + filters, see 2D above), `GET /categories/:slug` (with inherited attributes, brands)
- `GET /brands` (§12.13) → `{ data: { brands, top } }`: every brand with at least one live product, A–Z in the page's language, each `{ slug, name, letter, productCount, storeCount, hasDeals, departments: { slug, name }[], categories: { slug, name, shortName, icon, productCount }[] }`, best selling departments and categories first; `letter` is `#` for a name that starts with none. `top`: the slugs of the 8 that sold most in 30 days. The client filters by category and name itself.
- `GET /brands/:slug` → the same fields + `description` (or `null`), `rating: { avg, count }` over its products, `dealCount`; `404` without live products
- `GET /products`: see 4A and 4B above
- `GET /products/:idOrSlug` (5A) → `{ data }` in the page's language, publicly cached until the next sale starts or ends at the latest: `{ id, slug, title, titleEn, description, images[], brand, categories[] (the breadcrumb, top first), rating: { avg, count }, questionCount (5D: approved questions), axes[], variants[], specGroups[], nextSaleEnd }`. `404` unless the product is approved. 5G adds `reviewSummary: { text, count } | null` (§4.15.2), in the page's language.
  - `axes`: `{ key, name, type, options: { value, label, hex }[] }`; a variant's `attrs` maps each axis key to an option's value, `image` is an index in `images` or `null`.
  - A variant's `offers` are the active ones in stock of open stores, the buy box winner first (§4.3): `{ id, price, oldPrice, discountPct, saleEndsAt, flashDeal, soldPct, stock, warrantyMonths, shipsInDays, note, store: { slug, name, isPlatform, logo, rating, salesCount, returnDays } }`.
  - A merged product answers `308` with `Location: /api/v1/products/<new slug>`. The web page `/p/[id]/[slug]` redirects to the current id and slug too; because its skeleton is streamed first, browsers and crawlers get that as a 0-second redirect inside a `200`.
- `GET /products/:id/price-history?variantId&days=30|90|180` (5B; `days` is 90 by default) → `{ data: { points: { day, price }[] } }`, the oldest first, days in UTC, only those a price was seen on. It starts with the price the range began at, when known, and ends with today's price now (the buy box's), unless the variant is sold out. Cached like the product, until a running sale ends at the latest. `404` for another product's variant
- `GET /products/:id/similar` (5B) → `{ data: ProductCard[] }`, up to 5: the best sellers of the same category in stock, then of the categories beside it. Cached like `GET /categories`
- `POST /products/:id/views` (5B, guests too) → `204`: counts a view (§4.5) and keeps today's prices (§3.21)
- `GET /products/compare?ids=a,b,c` (5F, public, cached like `GET /categories`; 2–4 different ids of one leaf category, else `422 VALIDATION_ERROR`) → `{ data: { category: { slug, name }, products[], groups[] } }` in the page's language. Products that aren't approved any more are left out; fewer than 2 left is a `422` too.
  - `products`, in the asked order: `ProductCard` + `{ offerId, sales30d, sellerCount, specs, pros, con }`; `offerId`: the offer behind `price`, for "Add to cart" (`null` when sold out); `specs` maps an attribute's key to the spec as in `GET /products/:idOrSlug`'s `specGroups`; `pros` (up to 2) and `con` (or `null`) come from the review summary (§4.15.2).
  - `groups`: `{ name, attributes: { key, name, better }[] }[]`: the attributes at least one of them has filled in.
- `GET /search/suggest?q`, `GET /search/trending`, `GET /search/heard?q`, `POST /search/voice`: see 4C above
- `GET /home` (banners, flash deals, best sellers, rows, top brands, top stores — one call, cached 60 s; see 3A above)
- `GET /deals?sort&cursor&…`: see 4E above
- `GET /stores`: see 6A above
- `GET /stores/:slug` → the store card's fields + `{ businessType, createdAt, shipsInDays, returnDays }`; `404` when unknown or suspended. The same answer for everyone, so it can be cached: what a person likes comes from `GET /me/store-likes`
- `GET /stores/:slug/products?…` (the query and answer of `/products`, `q` and `facets` included, but only this store's own offers: its prices, stock and colors. Its searches don't count as trending)
- `GET /stores/:slug/reviews?cursor` (buyer reviews of items bought from this store, §4.15; newest first, 10 per page) → `{ id, rating, title, body, author, authorPhoto, createdAt, product: { slug, title }, variantLabel }[]`, `meta: { nextCursor, total, stars: { "5"…"1" } }`
- `GET /stores/:slug/reviewable` (signed in: your delivered items from this store, latest first, each product once) → `{ productId, title, image, variantLabel, deliveredAt, reviewed }[]`
- `PUT /stores/:slug/like`, `DELETE /stores/:slug/like` (idempotent; returns `{ likes, liked }`); `GET /me/store-likes` → `{ slug, likes }[]`, the stores you like with their counts now

**Reviews & Q&A**

- 5H: every review, question and answer below comes in the page's language (`Accept-Language`) with `original: { lang, …the written fields } | null`, the text as written; `null` when it shows as written (§4.15.3). `GET /stores/:slug/reviews` too, with `original: { lang, title, body } | null`
- New or edited reviews, questions and answers return `status: "pending"` (§4.15.1); the public lists return approved posts only; the caller's own pending post comes apart from them (reviews: `GET /products/:id/reviews/me`).
- `GET /products/:id/reviews?sort=helpful|newest|buyers&stars=1…5&limit&cursor` (5C; `limit` 1–10, 3 by default) → `{ id, rating, recommend, title, pros, cons, body, author, authorPhoto, isBuyer, variantLabel, store, likes, dislikes, createdAt }[]`, `meta: { nextCursor, total, avg, stars: { "5"…"1" } }` (the summary of every approved review, whatever the filter). Never cached, so a person who edits or deletes their public review sees it gone at once
- `GET /products/:id/reviews/me` (5C; signed in) → `{ review: { id, rating, recommend, title, pros, cons, body, status } | null, votes: { id, value, likes, dislikes }[] }`: the caller's own review (`mine`) and their votes on this product's reviews. Apart from the list, which is the same for everyone
- `PUT /products/:id/reviews/me { rating, recommend?, title, pros?, cons?, body, store? }` → `201`, or `200` for an edit, `{ id, status: "pending" }`. An edit replaces every field and takes a public review out of the ratings until it is approved again. `store`: the slug of the store whose page it is written on (for a product bought in two); it only adds: with a review already there it answers `409 CONFLICT`
- `DELETE /products/:id/reviews/me` → `204`, also when there is none; its votes go with it
- `PUT /votes/:targetType/:targetId { value: 1 | -1 }`, `DELETE /votes/:targetType/:targetId` → `{ id, value, likes, dislikes }` (idempotent; `value` is 0 after a delete; approved posts only, else `404`). `targetType`: `review`, `question` or `answer`
- `GET /products/:id/questions?cursor` (5D; 2 a page, newest first) → `{ id, body, author, authorPhoto, likes, dislikes, createdAt, answerCount, answers, answersCursor }[]`, `meta: { nextCursor, total }`. `answers` are the first 2 by most helpful (likes − dislikes, then oldest), each `{ id, body, author, authorPhoto, badge, likes, dislikes, createdAt }`; a seller's answer is signed with the store's name and logo, an admin's with Vendora's; `authorPhoto` (8L) is the author's profile photo (or that logo), `null` for initials; `answersCursor` (or `null`) is where `GET /questions/:id/answers?cursor` (5 a page, `meta: { nextCursor }`) goes on. Never cached, like the reviews
- `GET /products/:id/questions/me` (5D; signed in) → `{ questions: { id, body, status }[], answers: { id, questionId, body, author, authorPhoto, badge, status }[], votes: { id, value, likes, dislikes }[] }`: the caller's own pending and public posts there and their votes on its questions and answers
- `POST /products/:id/questions { body }`, `POST /questions/:id/answers { body }` (public questions only) → `201 { id, status: "pending" }`. The answer's `badge` is set here: `admin` (role), `seller` (an active store with an active offer on the product), `buyer` (a delivered item of it), else `null`
- `DELETE /questions/:id` (with its answers and every vote on them), `DELETE /answers/:id` → `204`; only your own, else `404`
- `PATCH /questions/:id { body }`, `PATCH /answers/:id { body }` (8I) → `{ id, status: "pending" }`: only your own, else `404`; like a new post it goes back to `pending`, drops its `reason` and translations and is translated again; a public answer leaves its question's `answerCount` until approved again
- Approval (10E, 11) goes through `approveQuestion` / `approveAnswer` (`server/src/modules/questions/question-approval.service.ts`): they update `answerCount` and send `question.approved` / `answer.approved` to the author, `question.created` (category `seller`) to the product's sellers and `answer.created` to the asker. Notification links are `/p/:id/:slug`

**Shopping**

- `GET /cart`, `POST /cart/items { offerId, qty }`, `PATCH /cart/items/:offerId { qty }`, `DELETE /cart/items/:offerId`, `POST /cart/merge { items }`, `POST /cart/items/:offerId/save`, `POST /cart/saved/:offerId/move { qty }` (7A; signed in) and `POST /cart/preview { items }` (7A; public, stores nothing); `items`: `{ offerId, qty, price }[]`, at most 50. All of them answer `200` with the whole cart, checked now, in the page's language: `{ shipments, totals: { itemCount, items, discount, shipping, total }, freeShippingOver, saved }`
  - `shipments[]`, one per store: `{ store: { slug, name, isPlatform, logo }, subtotal, shippingFee, shipsInDays, lines }`; `lines[]`: `{ offerId, product: { id, slug, title, image }, variant: { id, label, hex }, price, oldPrice, discountPct, stock, qty, max, lowered, priceWas, warrantyMonths }`. `stock: 0`: it can't be bought any more and counts in no total; `lowered`: fewer are left than were asked for; `priceWas`: the price when it was added, `null` when it is still the same. `saved[]`: `{ offerId, product, variant, price, oldPrice, discountPct, stock }`, the newest 20, always empty for guests
  - an unknown offer or line → `404`; nothing left of it → `409 OUT_OF_STOCK`; a 51st line → `409 CONFLICT`
- `POST /cart/discount { code }` (7D; signed in) → `{ code, amount, type, value, maxDiscount, itemCount, storeName }`: what the code takes off the cart as it is now. Stores nothing: the code is sent again at checkout. Its errors (§4.14) are `409`, `CODE_MIN_SUBTOTAL` with `details: { missing }`; 60 per 15 minutes
- `POST /checkout { addressId, paymentMethod, items: { offerId, qty, price }[], total, discountCode? }` (7C, 7D; the `Idempotency-Key` header is required, a UUID) → `201 { order: { id, number, status, total, expiresAt, paymentStatus }, paymentUrl? }` (`paymentStatus` since 8E: `pending` · `processing` (the gateway still decides: 3D Secure, processing, authorised; its page took an answer, so there is no `paymentUrl` and no second payment) · `failed` (card declined; the same page can be tried again) · `paid` · `expired`; every order shape that spreads this one carries it). `items` and `total` are the lines that can be bought and the total the buyer saw. `total` is after the code. `paymentMethod`: `wallet` or `gateway`; `paymentUrl` is there while a card payment is waited for
  - the same key again → the same order; anything differs from what the buyer saw → `409 CART_CHANGED`, `details: { cart }` (as `GET /cart`); another person's address → `404`; 20 per 15 minutes per user
- `GET /orders/:id` (7E; the buyer's own, else `404`; serves both the result page and the order page `/account/orders/:id`) → `{ order }`: as from checkout plus `paymentMethod`, `paidAt` (or `null`), `createdAt`, `address` (the snapshot with `label`), `totals: { itemsSubtotal, discount, shipping, total }`, `refunded` (cents gone back to the wallet from it, 8D), `shipments: { id, store: { name, isPlatform, logo }, arriveBy, status, history: { status, at, by }[], tracking: { number, carrier } | null, shippingFee, paid, items: { title, image, qty, variantLabel, unitPrice, product: { id, slug } }[] }[]` (in the asked language; `status`, `history`, `tracking` (once `sending`), `shippingFee`, `paid` (what the buyer paid for it) and the items' `variantLabel`, `unitPrice`, `product` since 8D) and `paymentUrl` while a card payment is waited for
- `POST /orders/:id/cancel` (7E; unpaid; again or once paid changes nothing) → `{ order }` as from checkout; it gives the stock and the code back at once
- `POST /orders/:id/payment/retry` (8C; the buyer's own, else `404`; shares verify's limit) → `{ order, paymentUrl? }` as from checkout: the page to pay an unpaid order on. A payment made meanwhile is applied first (then no `paymentUrl`); one the gateway cancelled is replaced by a new one; a declined card keeps its payment, which can be tried again; an order that is over has none
- `GET /me/orders?tab&q&page` (8C; signed in; `tab`: `active` (default) · `unpaid` · `delivered` · `cancelled`, the order statuses of the account tiles; `q`: part of the order number, other characters are dropped; 20 per page) → `{ data: { id, number, status, total, expiresAt, createdAt, paymentMethod, paidAt, shipments: { id, store: { name }, status, since }[], items: { title, image, qty, product: { id, slug } }[] }[], meta: { page, limit, total, totalPages, counts: { active, unpaid, delivered, cancelled } } }`, newest first. `items` are the order's first 4 (in the asked language); `counts` ignore `q`. `order.updated` makes it stale
- `POST /orders/:id/payment/verify` (7D; asks the gateway and pays the order if the money came → `{ order }` as from checkout; 60 per 15 minutes)
- `POST /shipments/:id/cancel { reason }` (8D; the buyer's own, else `404`; `reason`: `changed_mind` · `better_price` · `by_mistake` · `too_slow` · `other`) → `{ order }` as from `GET /orders/:id`. Only while `paid` or `checking`, else `409 SHIPMENT_NOT_CANCELLABLE`; the effects of §4.12 in one transaction, once however often it is sent; the reason is kept as the history entry's `note`. Sends `wallet.updated` and `order.updated` (status `paid`, or `cancelled` with the last shipment)
- `order.updated { id, status }` (Pusher, the buyer's channel) when an order is paid, expires or is cancelled, or one of its shipments is cancelled. Notifications (7E): `order.paid` and `order.expired` (`orders`), `order.refunded` (`payments`: money came after the order ended and went to the wallet), `shipment.created` (`seller`, to the store's owner); `params: { number }`. The buyer's ones link to the order page (8D).

**Account home**: `GET /me/summary` (8A; signed in) → `{ balance, orders: { inProgress, unpaid, delivered, cancelled } }`: the wallet in cents and the order tiles by order status (`paid` · `pending_payment` · `completed` · `cancelled` + `expired`). The Orders nav badge is `inProgress + unpaid`; the Notifications badge is `GET /notifications/unread-count`. `order.updated` and `wallet.updated` make it stale.

**Dashboard**: `GET /me/active-orders` (8B; signed in) → `{ data: { id, number, createdAt, shipments: { id, store: { name }, status, since, item: { title, image }, itemCount, trackingNumber }[] }[] }`: the newest 5 `paid` orders, newest first, with each shipment's `status` (`paid` · `checking` · `sending` · `delivered` · `cancelled`), `since` (when it got there), its first item (in the asked language) and `trackingNumber` while `sending` (else `null`). `order.updated` makes it stale.

**Wallet**: `GET /wallet` (7D; `last30Days` since 8E) → `{ balance, last30Days: { toppedUp, spent, refunded } }` (cents; the wallet's deposits, order payments and refunds of the last 30 days). `GET /wallet/transactions?type&period&page` (8E; `type`: `all` (default) · `deposit` · `payment` · `refund`; `period`: `30d` (default) · `90d` · `all`; 20 per page) → `{ data: { id, kind, amount, status, balance, at, order: { id, number } | null, shipment }[], meta: { page, limit, total, totalPages } }`, newest first: `kind` is the ledger kind, `amount` signed cents, `status` `done`, or for a top-up that moved no money (listed under `all` and `deposit`, `balance` `null`) `failed` (declined or canceled) or `processing` (the gateway still decides; past an unpaid order's hold time, `paymentTimeoutMin`, it is listed `failed`, since MockGateway never moves it on), `balance` what the wallet held right after it, `shipment` true for the refund of a cancelled shipment. `POST /wallet/deposits { amount }` (8E; $1–$10,000 in cents; the `Idempotency-Key` header is required, a UUID: the same key is the same top-up; 20 per 15 minutes) → `201 { deposit: { id, amount, status }, paymentUrl? }`; `status`: `pending` · `processing` · `paid` · `failed`; MockGateway returns the buyer to `/account/wallet?deposit=<id>`. `POST /wallet/deposits/:id/verify { failed? }` (8E; the buyer's own, else `404`; 60 per 15 minutes) → `{ deposit }`: asks the gateway and credits the wallet if the money came; `failed: true` (the payment page said the card failed) marks a still-unpaid top-up `failed`, and money that comes later is credited all the same. The webhook credits it too; either way once (ledger kind `deposit`, `ref.paymentIntentId`), then `wallet.updated`

**Account**

- Favorites: `GET /lists`, `POST /lists`, `PATCH /lists/:id`, `DELETE /lists/:id`, `GET /lists/:id/items`, `PUT /lists/:id/items/:productId`, `POST /lists/:id/items/:productId/move { toListId }`, `DELETE /lists/:id/items/:productId`
  - `GET /lists` (5E; signed in) → `{ id, name, isDefault, productIds, previews }[]`, Favorites first (made on this first read, so it always has an id), then the oldest first; `productIds` newest first; `previews`: the cover photos of up to 4 of the newest products still on sale. One call fills every heart on a page and the "Save to list" ticks, so there is no per-product `contains` endpoint
  - `POST /lists { name }` (5E; 1–40 chars, trimmed) → `201` the list; a 21st list → `409 CONFLICT`
  - `PATCH /lists/:id { name }` (5E) → `{ id, name }`; `DELETE /lists/:id` (5E) → `204`, its products with it. Favorites → `409 CONFLICT`; another person's list → `404`
  - `PUT /lists/:id/items/:productId` (5E) → `204`, idempotent; approved products only, else `404`; another person's list → `404`; a full list (200) → `409 CONFLICT`. `DELETE` → `204`, idempotent
  - `GET /lists/:id/items` (8F) → product cards (as `GET /products`), newest first; all of them (200 at most, so not paged, §14.6); products no longer approved are left out. Another person's list → `404`
  - `POST /lists/:id/items/:productId/move { toListId }` (8F) → `204`: out of this list, to the front of the target (the `PUT` rules apply to it; already there → stays where it is). Not in this list, or a target that isn't yours → `404`; the same list → `204`, nothing changes
- Visits: `GET /visits`, `POST /visits { productId }` (the product page calls it when signed in: `GET /products/:idOrSlug` is cached for everyone, so it can't record), `DELETE /visits`, `DELETE /visits/:productId`
- Addresses: `GET|POST /addresses`, `PATCH|DELETE /addresses/:id`, `POST /addresses/:id/default`; `GET /geo/search?q`, `GET /geo/reverse?lat&lng`, `GET /geo/cities`
- Notifications: `GET /notifications?unread&category&page&cursor`, `GET /notifications/unread-count`, `POST /notifications/:id/read`, `POST /notifications/read-all`, `GET|PUT /notifications/settings`
- Requests (8K): `GET /requests/me` → `{ data: { seller: Request | null, admin: Request | null } }`, the latest of each type (`null`: none, or the latest was cancelled). `Request`: `{ id, type, status, store, reason, createdAt, updatedAt }`; `store` is the seller form as sent plus `storeSlug` (`null` for admin); `reason` is set on `rejected`. `POST /requests { type: "seller", payload: { storeName, description, businessType, contact: { email, phone }, address: { country, city, line1 } } }` or `{ type: "admin" }` → `201 { data: Request }`; the server makes `storeSlug` from the name, unique among stores and waiting requests (`-2`, `-3`…); `409 CONFLICT` with one waiting of that type already, a store already (seller), `role: admin` already (admin) or no store (close_store). `POST /requests { type: "close_store" }` asks to close the caller's store (§4.23); `GET /requests/me` also returns `closeStore: Request | null` (the latest for the current store, `pending` or `rejected` only) and `store: { name, slug, status } | null` (the caller's store). `POST /requests/:id/cancel` → `{ data: Request }` (`409 INVALID_TRANSITION` unless `pending`). Each change sends `request.updated { id, status }` on the person's channel. The logo joins with `POST /uploads/images` (8L).
- Reviews/questions by me: `GET /me/reviews`, `GET /me/questions`
  - `GET /me/reviews?page` (8I; signed in; 20 per page) → `{ data: { id, rating, recommend, title, pros, cons, body, original, status, reason, isBuyer, variantLabel, likes, dislikes, createdAt, product: { id, slug, title, image } }[], meta: { page, limit, total, totalPages, counts: { reviews, questions } } }`, the caller's own in every `status` (`pending` · `approved` · `rejected` · `hidden`), newest first; `reason` is the admin's (rejected or hidden, else `null`); the text in the asked language with `original` (§4.15.3). Editing a review drops its `reason`
  - `GET /me/questions?page` (8I; same paging and `meta`) → `{ data: { id, body, original, status, reason, likes, dislikes, createdAt, answerCount, answer, product }[] }`: `answer` is the most helpful approved answer (as on the product page, with `author`, `badge`, `original`), or `null`

**Seller** (`/seller/*`, requires a store)

- Every `/seller/*` route needs a store: signed in without one → `403 FORBIDDEN`.
- `GET /seller/summary` (the panel frame on every seller page): `{ store: { id, name, slug, logo, status, rating: { avg, count }, createdAt }, balance: { available, pending }, badges: { shipments, offers, products } }` (`shipments`: paid/checking/sending; `offers`: active offers with ≤ 3 units left; `products` (9E): submissions and edit suggestions in review)
- `GET /seller/dashboard?days=7|30` (default 30): `{ days, kpis: { sales, previousSales, net, pending, activeShipments, orders, rating }, chart: [{ date: "YYYY-MM-DD", sales, orders }] (one per UTC day, oldest first), lowStock: [{ offerId, title, image, variant: { label, hex }, stock }] (≤ 5, fewest first), latest: [{ id, orderNumber, title, image, itemCount, status, sellerNet, createdAt }] (5 newest paid shipments), checklist: { storePage, code } | null }`. `sales` = `subtotal − sellerDiscount` of paid, not cancelled shipments; `previousSales` covers the `days` before; `checklist` is set only while the store has no offers and no shipments
- Catalog search for "sell this" (9B): `GET /seller/catalog?q&category` (`q` 2+ letters, `category` a slug, its subtree) → `{ data: { id, slug, title, image, brand, category, sellerCount, fromPrice, variantCount, mineCount }[] }`, approved products only, best sellers first, the first 20; `mineCount`: variants the store has an offer on. `GET /seller/catalog/:id` → `{ data }`: the same head plus `english: { title, description }` (9E, the text "Suggest an edit" starts from), `axes: { key, name, type, options: { value, label, hex, pending }[] }[]` (the category's options, and on `color` the seller colors approved or the store's own in review, `pending: true`) and `variants: { id, attrs, label, hex, pending, offer: { id, price, stock, status } | null }[]` (another store's colors in review left out). `404` unless approved
- My products (9E): `GET /seller/products?page` → `{ data: Submission[], meta: { page, limit, total, totalPages, counts: { submissions, suggestions } } }`, 20 a page, newest first; `Submission` = `{ id, slug, title, image, brand, category, status, reason, offerCount, createdAt }` (`reason` on `rejected`, `offerCount` the store's active offers on it). `GET /seller/products/:id` → `{ data }`: the store's own submission in the `POST /seller/products` body's shape plus `{ id, status, reason }` (a variant names a new color by its name), `404` for another store's. `PATCH /seller/products/:id` takes that body again (checked as `POST`, `409 POSSIBLE_DUPLICATE` without `different`) → `{ data: { id, slug, status: "pending" } }`: back in review, the reason cleared, its variants and offers replaced; only while `pending`/`rejected`, else `409 INVALID_TRANSITION`. `POST /seller/products/:id/suggestions { field: title|description|images|specs, text }` → `201 { data: { id, status: "pending" } }` (§4.1.2): `text` 3–120 (title), 20–2000 (description) or 10–1000 characters (a note); an approved product with the store's active offer, else `404` / `403`; the same English text → `422`; one waiting for that field → `409 CONFLICT`. `GET /seller/suggestions?page` → `{ data: { id, product: { id, slug, title, image }, field, text, status, reason, createdAt }[], meta }` (meta as `GET /seller/products`)
- New product (9C): `GET /seller/categories/:slug` → `{ data: { slug, path, specs, axes, brands } }` for an active **leaf** (`404` for a folder): `path` the names from the top down; `specs` the non-variant attributes `{ key, name, type: text|number|select|multiselect|boolean, unit, min, max, options: { value, label, hex }[], required }[]`; `axes` the variant attributes `{ key, name, type: color|select, options }[]`; `brands` `{ slug, name }[]` (every active brand, A–Z). `POST /seller/products[?dryRun=1] { category, brand, title: L10n, description: L10n, images: url[], specs, colors?: { name, hex }[], variants: { attrs, price, salePrice?, saleEndsAt?, stock, warrantyMonths, shipsInDays, note? }[], different? }` → `201 { data: { id, slug, status: "pending" }, meta: { possibleDuplicates } }`: `title.en` 3–120 and `description.en` 20–2000 characters (empty translations left out); `images` 1–10 URLs `POST /uploads/images?kind=product` answered; `specs` checked against the leaf's attributes (§4.1.1, `422` keyed `specs.<key>`); every variant takes one option of **every** axis, on `color` also a name from `colors` (a new seller color, reviewed with the product); 1–50 variants, each with the store's offer (`pending` until the product is approved, §4.1). `possibleDuplicates` (up to 5, the `GET /seller/catalog` head, closest first): approved products of the leaf with the same brand and either a similar title or every identity attribute equal (identity attributes alone are too broad: screen size, headphone type). With `dryRun=1` nothing is written and `data` is `null`; without it, duplicates and no `different: true` → `409 POSSIBLE_DUPLICATE` (`details.possibleDuplicates`)
- Variants: `POST /seller/products/:id/variants { attrs, color? }` (9B) → `201 { data: { id } }`: `attrs` takes one option per axis; with `color: { name, hex }` (2–24 characters, `#RRGGBB`) `attrs` leaves out `color` and a new seller color goes on the product in review (§4.2). A name the category or the product has → `422`; a variant already there → `409 CONFLICT`
- Offers: `GET /seller/offers?…`, `POST /seller/offers { offers: { variantId, price, salePrice?, saleEndsAt?, stock, warrantyMonths, shipsInDays, note? }[] }` (9B; 1–50, one per variant, all or none) → `201 { data: { ids } }`: a sale starts now and ends at `saleEndsAt` (7 days without one); an offer on a color in review is `pending`, the rest `active`; one the store already has → `409 CONFLICT`.
  - My offers (9D): `GET /seller/offers?tab=all|active|paused|low|out&q&page` → `{ data: SellerOffer[], meta: { page, limit, total, totalPages, counts: { all, active, paused, low, out } } }`, 20 a page, newest first; `low`: active with 1–3 units nobody holds, `out`: none left (any status); `q` matches the product title. `SellerOffer` = `{ id, product: { id, slug, title, image }, variant: { label, hex }, price, salePrice, saleEndsAt, stock, reserved, warrantyMonths, shipsInDays, note, status }`: `salePrice`/`saleEndsAt` only while a sale runs (else `null`), `stock` the units the store has, `reserved` those unpaid orders hold, `note` as typed or `null`.
  - `PATCH /seller/offers/:id { price?, salePrice?: int | null, saleEndsAt?, stock?, stockBy?: 1 | -1, warrantyMonths?, shipsInDays?, note?: string | null, status?: "active" | "paused" }` → `{ data: SellerOffer }`: a new or changed sale price starts a sale now (`saleSold: 0`, `saleEndsAt` or 7 days), `null` ends it; `stockBy` is the row stepper (a step, so it never undoes a sale made meanwhile); stock never goes below `reserved` (`409 CONFLICT`); `status` on a `pending` offer → `409 CONFLICT`. `DELETE /seller/offers/:id` → `204`; one unpaid orders hold → `409 CONFLICT` (pause it instead). `POST /seller/offers/bulk { ids (1–100), action: pause|resume|delete }` → `{ data: { changed, paused, changedIds, pausedIds } }`: `pending` offers are skipped by pause/resume; a held one is paused instead of deleted (`paused`/`pausedIds` are those). A deleted offer is kept for 10 minutes for Undo: `POST /seller/offers/restore { ids (1–100) }` → `{ data: { restored } }` puts it back as it was (same id, stock and sale); ids no longer kept are left out; a variant the store sells again meanwhile → `409 CONFLICT`. Other stores' offers → `404` (bulk leaves them out). Every change refreshes the product's stats and today's price point (5A.2, 5B)
- Shipments (9F): `GET /seller/shipments?tab&q&page` (`tab`: `active` (default: paid/checking/sending) · `delivered` · `cancelled`; `q`: part of the order number; 20 per page; shipments never paid are left out) → `{ data: { id, orderNumber, paidAt, buyer: { name, city }, status, subtotal, sellerNet, items: { title, image, qty }[] (first 3) }[], meta: { page, limit, total, totalPages, counts: { active, delivered, cancelled } } }`, newest first. `GET /seller/shipments/:id` → `{ data }`: the row plus `history: { status, at, by }[]`, `tracking: { number, carrier } | null`, every item `{ title, image, variantLabel, qty, unitPrice }`, `sellerDiscount`, `code` (the store's code the buyer used, or `null`), `refund` (what the buyer gets back on cancel), `commissionRate`, `commission`; another store's is `404`. Every action below answers with that `{ data }`: `POST /seller/shipments/:id/status { status, trackingNumber? }` (next status only, else `409 INVALID_TRANSITION`; `sending` needs `trackingNumber` or one saved earlier, else `422 TRACKING_REQUIRED`; `delivered` moves `sellerNet` pending → available (`sale_released`), adds to the store's `salesCount` and completes the order once no shipment is open), `PATCH /seller/shipments/:id/tracking { trackingNumber }` (6–30 letters, digits, spaces or dashes, kept upper case; while `paid`/`checking`/`sending`, else `409 INVALID_TRANSITION`), `POST /seller/shipments/:id/cancel { reason }` (`out_of_stock` · `damaged` · `buyer_asked`; `paid`/`checking`, else `409 SHIPMENT_NOT_CANCELLABLE`; the effects of §4.12), `GET /seller/tracking-number` → `{ data: { trackingNumber } }` (a generated number to prefill). Each step sends `order.updated` (buyer's channel) and `shipment.updated { id, status }` (store channel; the buyer's cancel too); a paid order sends `shipment.created { id }` to each store. Buyer notifications (`orders`, `params: { number }`, link to the order page): `shipment.checking`, `shipment.sending` (plus the order on the way email), `shipment.delivered`, `shipment.cancelled` (by the store). `shipment.created` links to `/seller/shipments/:id`
- Earnings (9G): `GET /seller/earnings` → `{ data: { available, pending, lifetimeNet, commissionPaid, commissionRate, bank: { holderName, iban } | null } }` (`lifetimeNet`: released sales plus pending; `commissionPaid`: on delivered shipments; `bank`: the last withdrawal's, to prefill). `GET /seller/earnings/ledger?bucket=all|available|pending&page` → `{ data: { id, kind, bucket, amount, balanceAfter, at, order: { id, number } | null, ibanLast4 }[], meta: { page, limit, total, totalPages, empty } }`, 20 a page, newest first (`amount` signed; `ibanLast4` on withdrawal entries; `empty`: nothing ever moved). `GET /seller/withdrawals?page` → `{ data: { id, amount, ibanLast4, status, reason, createdAt }[], meta }` (20 a page, newest first; `reason` on `rejected`). `POST /seller/withdrawals { amount, holderName, iban }` with an `Idempotency-Key` (UUID) → `201 { data }` (that row): `amount` ≥ 1000 cents, `holderName` 3–80 characters, `iban` 2 letters + 2 digits + 10–30 letters or digits (spaces dropped, kept upper case); the amount leaves `available` at once (`withdrawal` entry) and the withdrawal waits as `pending` for an admin (10M); more than available → `409 INSUFFICIENT_FUNDS`; the same key again answers the same withdrawal. Sends `withdrawal.updated { id, status }` on the store channel
- Codes (9H): `GET /seller/discount-codes?page` → `{ data: SellerCode[], meta: { page, limit, total, totalPages } }`, 20 a page, newest first. `SellerCode` = `{ id, code, type, value, maxDiscount, minSubtotal, startsAt, endsAt, totalLimit, perUserLimit, usedCount, isActive, status, scope: { categories: { id, name }[], brands: { id, name }[] }, announcement: { at, count } | null }`; `value` is a percent or cents, `maxDiscount`, `totalLimit` and `endsAt` (never ends) may be `null`; `status`: `active` · `paused` · `scheduled` · `expired` · `used_up`; `announcement.count` is `null` until it goes out (a code that starts later). `POST /seller/discount-codes { code, type, value, maxDiscount?, minSubtotal?, startsAt, endsAt?, totalLimit?, perUserLimit?, scope?: { categoryIds, brandIds }, isActive?, announce?: true }` → `201 { data: SellerCode }`; `PATCH /seller/discount-codes/:id` takes any of those fields (`null` clears `maxDiscount`, `totalLimit` or `endsAt`; `announce: true` announces it if it never was) → `{ data: SellerCode }`; `DELETE` → `204` (past orders keep their discount). `code` is upper-cased, `[A-Z0-9-]{4,20}`, unique across Vendora: a taken one is `422` on `code`; a percent over 90 is `422` on `value`, an end not after the start `422` on `endsAt`; a fixed code has no `maxDiscount`. `POST /seller/discount-codes/:id/announce` → `{ data: SellerCode }`, once per code (`409 ALREADY_ANNOUNCED`), only an active code that hasn't ended (`409 CONFLICT`); the answer already counts who it reached. `GET /seller/discount-codes/audience` → `{ data: { count } }`. `GET /seller/discount-codes/scope?kind=category|brand&q` → `{ data: { id, name, productCount }[] }`: the leaf categories or brands of the store's own offers, most products first, at most 20, `q` matched in the page's language or English. Another store's code is `404`. The `promotions` notification is `code.announced` with `params: { store, code, type, value, min, ends }` (`value` percent or dollars, `min` dollars, `ends` ms, `0` when it never ends) and links to the store page
- Store (9J): `GET /seller/store` → `{ data: { id, name, slug, logo, description: L10n | null, businessType, returnDays, contact: { email, phone }, address: { country, city, line1 } } }` (`description` in every language). `PATCH /seller/store { name?, logo?, description?, businessType?, returnDays?, contact?, address? }` (at least one) → the same answer: `name` 2–60 characters, unique whatever the case (`409 CONFLICT`, `details.fields.name`); `logo` a URL `POST /uploads/images?kind=logo` answered, or `null` to remove it; `description.en` 20–1000 characters; `returnDays` `0 | 7 | 14 | 30`; `contact` and `address` whole, as in the seller request. The slug never changes. The public store page (`GET /stores/:slug`) shows the changes at once (after its 60 s CDN cache)
- Reviews & questions (§12.7): `GET /seller/reviews?product&stars=5|low&q&page`, `GET /seller/questions?product&filter=unanswered|answered|all&q&page` (approved posts on products the store sells; the store's own pending answers included), answering via `POST /questions/:id/answers`, `POST /seller/reports { targetType, targetId, reason, note? }`
  - (9I) Both pages by 20, newest first, `q` matched in the text as written; `product` must be one the store has an offer on (approved), else `404`. Both `meta` carry `{ page, limit, total, totalPages, counts: { unanswered, reviews }, products: { id, title }[] }` (the tabs' counts and the product dropdown).
  - `GET /seller/reviews` → `{ id, rating, recommend, title, pros, cons, body, original, author, authorPhoto, isBuyer, variantLabel, likes, dislikes, createdAt, product: { id, slug, title, image } }[]`; `meta.summary: { avg, count, stars }` over the chosen product (or all), whatever `stars` and `q`.
  - `GET /seller/questions` → `{ id, body, original, author, authorPhoto, likes, dislikes, createdAt, product, answered, answers }[]`; `answers` (oldest first) are the published ones and the store's own in any status, each `{ id, body, original, author, authorPhoto, badge, likes, dislikes, createdAt, status, reason, mine }`. `answered`: the store has a published answer; one in review (shown with the question, "In review") or rejected still counts as unanswered (owner, 2026-12-23).
  - `POST /seller/reports` → `201 { id }`: `targetType` = review | question | answer, an approved post on a product the store sells (else `404`); `reason` = `rude` | `spam` | `offTopic` | `other` (`note`, up to 500, required with `other`). A store has one open report per post: reporting it again changes the reason. The post stays up until an admin acts (10E).
- Images: `POST /uploads/images?kind=product|banner|logo|avatar` (seller/admin; `avatar` for any user) → `{ url }`. `kind=product` (9C; `403` without a store or `role: admin`) must be a PNG or WebP of at least 800 × 800 with a transparent background (an alpha channel and four see-through corners, §14.8), else `422 IMAGE_NOT_TRANSPARENT`; stored as a WebP up to 1600px that keeps its alpha. `kind=logo` (9J; `403` without a store or `role: admin`) is stored as the avatar is, a 512px square WebP.
- Translate: `POST /translate { fields: { [key]: enText } }` (seller or admin; 1–20 fields, each up to 2000 characters; 20 an hour per user) → `{ data: { fa: {…}, ar: {…}, ckb: {…} } }`; no AI or a failed call → `503 TRANSLATION_UNAVAILABLE`

**Admin** (`/admin/*`)

- `GET /admin/summary` (10A; the panel frame on every admin page): `{ autoProcess: { enabled, intervalSec }, waiting: { requests, products, suggestions, moderation, withdrawals } }`, each queue `{ count, oldest }` (`oldest`: when its longest-waiting item came in, or `null`; `moderation` = pending reviews + questions + answers). The nav badges and the dashboard's "Waiting for you" read it.
- `GET /admin/dashboard?days=7|30` (10A; default 30): `{ days, commissionRate, kpis: { gmv, previousGmv, revenue, commissions, orders, newUsers, newSellers }, chart: [{ date, sales, orders }] (one per UTC day, oldest first), revenue: { commissions, vendoraSales, shipping, platformDiscounts }, topStores: [{ id, name, slug, logo, isPlatform, status, sales, commission }] (≤ 5, most sales first) }`. Sales count as on the seller dashboard (`subtotal − sellerDiscount` of paid, not cancelled shipments) across every store; `revenue` = commissions + Vendora's own sales + shipping fees − platform discounts (§4.25); `orders` counts an order with several stores once; `newSellers` = stores opened in the period
- Catalog: categories (10F): `GET /admin/categories` → `{ data: { id, slug, name, shortName, parentId, icon, image, order, isActive, attributes, productCount }[] }` (every category, siblings in order, `L10n` in full, `attributes` its own `AttributeDef`s, `productCount` products in it and below in any status); `POST /admin/categories { name, shortName?, slug?, parentId?, icon?, image?, isActive? }` → `201 { data: { id } }` (last among its siblings; `slug` from the English name when left out, a taken one `422` on `slug`; 3 levels at most, `422`; under a category products sit in, `409 CONFLICT`); `PATCH /admin/categories/:id` (the same fields but `parentId`, `null` clears `shortName`, `icon`, `image`, and `attributes`: its own list, whole) → `204`: keys unique over what it inherits and what lies below it (`422`); with products in it or below, an attribute can't be removed and its type, variant flag and options stay (`409 CONFLICT`, `details.key`); `POST /admin/categories/reorder { ids }` (every sibling once, in the new order) → `204`; `DELETE /admin/categories/:id` → `204`, `409` with categories below it or products in it. Brands (10G): `GET /admin/brands?q&page` (every brand, the featured first in their order, then A–Z; `q`: part of the name in any language; 20 a page) → `{ data: { id, slug, name, logo, description, categories: { id, name }[], isActive, featuredOrder, productCount }[], meta: { page, limit, total, totalPages } }` (`name`, `description` `L10n` in full; `categories` the leaves its products sit in, `productCount` its products, both in any status); `POST /admin/brands { name, slug?, logo?, description?, isActive? }` → `201 { data: { id } }` (`slug` from the English name when left out, a taken one `422` on `slug`; `logo` a URL `POST /uploads/images?kind=logo` answered); `PATCH /admin/brands/:id` (the same fields, `null` clears `logo` and `description`, plus `featuredOrder`: its place 1–16 on the home row, clamped to the end, the others close up; `null` takes it off; a 17th is `409 FEATURED_FULL`) → `204`; `DELETE /admin/brands/:id` → `204`, `409 CONFLICT` while products use it. Products (10C, below), suggestions (10D: `GET /admin/suggestions?status=pending|approved|rejected&page` → `{ data: { id, product: { id, slug, title, image }, store: { id, name, logo } | null, field, now, text, status, reason, createdAt }[], meta: { page, limit, total, totalPages, counts } }`, oldest waiting first, newest decided first; `now` is the English text the page has, or had before the approval, `null` on a photos or specs note; `POST /admin/suggestions/:id/approve|reject { reason }|reopen` → `204`, `409 INVALID_TRANSITION` when it isn't waiting (approve/reject) or is (reopen); approving a title or description sets the product's English text and keeps the old one for `reopen` (Undo), which puts it back; the seller gets `suggestion.approved` / `suggestion.rejected`), Vendora offers (10H: the seller's Sell and My offers endpoints (9B, 9D) under `/admin/vendora`, scoped to the platform store: `GET /catalog`, `GET /catalog/:id`, `POST /products/:id/variants`, `POST|GET /offers`, `POST /offers/bulk`, `POST /offers/restore`, `PATCH|DELETE /offers/:id`; another store's offer is `404`; a new color Vendora adds is `approved` at once)
- Orders (10B): `GET /admin/orders?q&status&page` (every order, unpaid and expired ones too, newest first, 20 per page; `q`: part of the order number or of the buyer's name; `status`: the payment pill, `paid` (paid or completed) · `pending` · `expired` · `refunded` (cancelled)) → `{ data: { id, number, createdAt, status, paymentMethod, buyer: { name, avatarUrl, city }, stores: { name, logo }[], total }[], meta: { page, limit, total, totalPages, counts: { orders, shipments } } }`. `GET /admin/shipments?q&store&status&page` (every shipment, same `q`, `store`: one store's id, `status`: one shipment status) → `{ data: { id, orderId, orderNumber, createdAt, status, store: { id, name, logo, isPlatform, owner }, buyer: { name, avatarUrl, city }, subtotal }[], meta: { page, limit, total, totalPages, counts, stores: { id, name }[] } }` (`stores`: every store, for the filter). `GET /admin/orders/:id` (read-only) → `{ data }`: the buyer's `GET /orders/:id` order without `paymentUrl`, plus `buyer: { name, avatarUrl }`, `commission` (the order's total) and each shipment's `store.id` and `commission`. Vendora's own shipments use the seller shipment endpoints (9F) under `/admin/vendora/shipments` (the list, `GET /:id`, `POST /:id/status`, `PATCH /:id/tracking`, `POST /:id/cancel`, and `GET /admin/vendora/tracking-number`), scoped to the platform store; another store's shipment is `404`
- Products (10C): `GET /admin/products?status=pending|approved|rejected|hidden&q&store&page` (`q`: every word in the title, brand or category; `store`: the id of the store that sent it or named a color, or `admin` for admins' own; default `pending`: submissions and live products with a seller color in review, oldest first; the other tabs newest first; 20 a page) → `{ data: { id, slug, title, image, brand, category, status, reason, by: { name, logo, isPlatform } | null, newColors, offerCount, createdAt }[], meta: { page, limit, total, totalPages, counts: { pending, approved, rejected, hidden }, stores: { id, name }[] } }` (`counts` under the same `q` and `store`; `stores`: every store that sent a product, for the filter; `by`: the store that sent it, or of the color in review; `null` for an admin's own; `newColors`: seller colors in review; `offerCount`: active offers). `GET /admin/products/:id` → `{ data }`: the row's fields plus `category` (names from the top down), `images`, `by.owner: { name, avatarUrl }`, `specs` (every spec of the leaf as `PublicSpec`, or `{ key, name, type: "missing" }`), `colors: { value, label, hex, status, store }[]` (the colors its variants use; `store` names a seller color's store), `description`, `languages` (locales both title and description are written in), `offers: { variants, price, stock }` (waiting or live offers) `duplicates` (`GET /seller/catalog` heads plus `match`, 0–100, the §4.1 duplicate check against the other approved products), `variants: { attrs, label, hex }[]` (the merge preview maps equal `attrs`) and `editable: { category, brand, title, description, images, specs }` (in full, what `PATCH` takes). `POST /admin/products/:id/approve` (pending → approved, its pending offers go live, stats and price history follow, the seller is told `product.approved`), `/reject { reason }` (10–300 characters; pending → rejected, offers keep waiting, `product.rejected`), `/hide`, `/unhide` (approved ↔ hidden), `/merge { intoId }` (§4.1; into an approved product with the same variant axes, else `422` / `409 CONFLICT`), `/colors/:value/approve|reject` (a seller color in review, §4.2: approve sets it approved and its pending offers live; reject removes it with its variants and offers), and the client's Undo: `/reopen` (approved or rejected → pending, the reason cleared, an approved one's offers from the sending store wait again) and `/colors/:value/reopen` (an approved seller color → pending with its store's offers): `204`, or `409 INVALID_TRANSITION` when the status changed meanwhile. `PATCH /admin/products/:id { brand, title, description, images, specs }` → `204`: the product's own fields, checked as `POST /seller/products` checks them; the category and variants stay. Admins create products with the seller wizard: `GET /admin/categories/:slug/form` (= `GET /seller/categories/:slug`) and `POST /admin/products[?dryRun=1]` (= `POST /seller/products`), `approved` at once with Vendora's offers live and `createdBy.storeId` null. The §4.1 duplicate check's heads also carry `match` on the seller endpoints.
- Requests (10I, §4.23): `GET /admin/requests?type=seller|admin|close_store&status=pending|decided&page` (default `seller`, `pending`; waiting oldest first, decided (approved or rejected) newest first; 20 a page) → `{ data: { id, type, status, user: { id, name, email, avatarUrl }, store, closing: { name, slug, logo, openShipments } | null, reason, decided: { by, at } | null, createdAt }[], meta: { page, limit, total, totalPages, counts: { seller, admin, close_store } } }`: `store` is the seller form as sent (`null` for the others); `closing` the store a close-store request is about (once closed only its `name`, `slug` and `logo` `null`); `openShipments` its shipments not yet `delivered`/`cancelled`; `decided.by` the admin's name, `null` for auto-process; `counts` what waits, per type. `POST /admin/requests/:id/approve` (seller: the store opens `active` and its owner's `storeId` is set, `409 CONFLICT` when they have a store or the name or link was taken meanwhile; admin: `role: admin`; close_store: the store and what only it owns are deleted as §4.23 says, `409 STORE_BUSY` while a shipment is open), `/reject { reason }` (10–300 characters) and the client's Undo `/reopen` (rejected → pending; an approval has no Undo, so the client confirms first): `204`, `409 INVALID_TRANSITION` when it isn't in the status the action starts from. Each change sends `request.updated` on the person's channel, and a decision the `requests` notification `request.approved` / `request.rejected` (`params: { kind, reason }`)
- Users (10J, §2.1): `GET /admin/users?q&role=user|seller|admin&status=active|deactivated&page` (newest first, 20 a page; `q`: part of the name or email; `seller`: a user with a store, `user`: one without, an admin with a store is `admin`) → `{ data: { id, name, email, avatarUrl, role, status, store: { id, name } | null, orders, wallet, createdAt, me }[], meta: { page, limit, total, totalPages } }` (`orders`: orders they paid for, refunded ones too; `wallet`: the available balance in cents; `me`: the admin asking); `GET /admin/users/:id` → `{ data }`, the same with `store: { id, name, slug, logo, city, salesCount, status } | null`; their orders are `GET /admin/orders?buyer=<id>`. `PATCH /admin/users/:id { role?: "user" | "admin", status? }` → `204`: your own account `409 OWN_ACCOUNT`, leaving no active admin `409 LAST_ADMIN` (two admins demoting each other at once: one of them wins). A role change sends them the `security` notification `role.changed` (`params: { role }`, links to `/admin` or `/account`); every change sends `me.updated`. Deactivating ends all their sessions at once (the next request is `401 SESSION_REVOKED`) and they can't sign in (`401 INVALID_CREDENTIALS`)
- Stores (10K, §2.3): `GET /admin/stores?status=active|suspended&page` (Vendora first, then the newest; 20 a page) → `{ data: { id, name, slug, logo, isPlatform, status, reason, owner: { id, name, avatarUrl } | null, city, rating: { avg, count }, salesCount, balance: { available, pending } | null, createdAt }[], meta: { page, limit, total, totalPages, counts: { all, active, suspended } } }` (`reason`: why it was suspended; `balance` in cents, `null` for Vendora, whose sales go to the platform account); `GET /admin/stores/:id` → `{ data }`, the same plus `contact: { email, phone }`, `productCount` and `offerCount` (live offers and those the suspension holds). `PATCH /admin/stores/:id { status: "suspended", reason } | { status: "active" }` → `204` (`reason` 3–500 characters, else `422`; Vendora `409 CONFLICT`; its status as it is changes nothing). Suspending moves the store's `active` offers to `suspended` (off every storefront list, page and cart) and activating moves them back; paused and pending offers stay as they are, and a pending one approved meanwhile waits as `suspended`. While suspended, every seller write is `403 STORE_SUSPENDED` (the panel reads). The store's channel gets `store.updated`
- Discount codes (10L, §4.14): platform codes (no store; Vendora pays) through the seller's code endpoints (9H) under `/admin/discount-codes`: `GET ?page`, `POST`, `PATCH|DELETE /:id`, `POST /:id/announce`, `GET /audience` (every active user with promotions on), `GET /scope` (the whole catalog). Another store's code is `404`. An announced platform code comes from "Vendora" (`params.store`) and links to the home page. Each code (the seller's too) also has `given`: cents taken off by the orders that still hold a use; the list's `meta.stats` = `{ redemptions, given, active }` (uses in the last 30 days, cents taken off so far, codes active now)
- Reviews & Q&A (10E): `GET /admin/moderation/:type?status=pending|approved|rejected|hidden&q&page` (`type` = review | question | answer; default `pending`, oldest first, the other filters newest first, 20 a page; `q`: part of the text as written) → `{ data: { id, type, product: { id, slug, title, image }, author: { name, avatarUrl }, badge, rating, title, body, pros, cons, original, question, answerCount, status, reason, decided: { by, at } | null, reports: { id, store: { name, logo }, reason, note, createdAt }[], createdAt }[], meta: { page, limit, total, totalPages, counts: { review, question, answer } } }`: the text in the page's language with `original` (§4.15.3); `rating`, `title`, `pros`, `cons` on reviews (else `null` / `[]`); `question` (its text, with `original`) on answers; `answerCount` (approved) on questions; `badge` `buyer` on a buyer's review, an answer's own; a seller's or admin's answer is signed by the store or Vendora; `decided.by` is the admin's name, `null` for auto-process; `reports` are the open ones; `counts`: what waits, per type. `POST /admin/moderation/:type/:id/approve` (pending → approved), `/reject { reason }` (pending → rejected), `/hide { reason }` (approved → hidden; closes its open reports), `/show` (hidden → approved) and the client's Undo `/reopen` (approved or rejected → pending): `204`, `409 INVALID_TRANSITION` when it isn't in the status the action starts from, `404` for an unknown post; `reason` 10–300 characters. Each change updates the product and store ratings (reviews) or `answerCount` (answers) and tells the author: `review.approved|rejected|hidden|shown` (category `reviews`), `question.rejected|hidden`, `answer.rejected|hidden` (`qa`, with `params.reason`), and approving a question or answer as in 5D, plus `answer.added` to the others who answered it. A seller's new report sends `report.created { store, product }` (category `admin`) to every admin. `autoAt` joins with 11A
- Finance: `GET /admin/finance/summary?from&to&groupBy`, `GET /admin/finance/ledger?account&kind&cursor`, `GET /admin/withdrawals`, `POST /admin/withdrawals/:id/approve|reject`, `POST /admin/adjustments`
- Content: `/admin/banners` CRUD + reorder
- Settings: `GET|PATCH /admin/settings`; Vendora's own store settings (`returnDays`, §3.5): `GET|PATCH /admin/vendora/store`
- Audit: `GET /admin/audit-log?actor&action&from&to&cursor`
- Demo: `POST /admin/demo/reset` (re-runs the demo seed; confirm phrase required)

**Machine endpoints (server domain, no cookies)**: `POST /webhooks/mockgateway` (8E: acts on `payment_intent.succeeded`, `.payment_failed`, `.requires_action`, `.processing` and `.canceled`, each by re-reading the payment from the gateway; `payment_failed` is what tells a declined card from an unused page, for orders and top-ups alike), `POST /internal/jobs/advance`, `POST /internal/jobs/expire-order`, `POST /realtime/auth` (cookie-authenticated, called by pusher-js through the client rewrite), `GET /health`.

---

## 8. Realtime and background jobs

### 8.1 Pusher Channels

- Free **Sandbox** plan (checked 2026-12-19: 200k messages/day and 100 concurrent connections). One Pusher app for local and production (owner, 2026-12-19).
- Server publishes with the `pusher` npm package **after** the DB transaction commits. Client uses `pusher-js`, whose channel authorization calls `POST /api/v1/realtime/auth` through the API client (same-origin, cookies + CSRF header, token refresh).
- **Channels**:
  - `private-user-<userId>`: `notification.created`, `order.updated`, `shipment.updated`, `wallet.updated`, `request.updated`, `review.updated`, `qa.updated` (own post approved, rejected, hidden or translated), `me.updated` (role/store changed).
  - `private-store-<storeId>`: `shipment.created`, `shipment.updated`, `earnings.updated`, `product.updated` (submission or edit suggestion decided), `store.updated` (suspended or active again, 10K), `withdrawal.updated`, `review.updated`, `qa.updated` (a post on a product the store sells was published or hidden).
  - `private-admins`: `queue.updated` (counts of waiting items), `request.created`, `order.created`, `settings.updated`.
  - `public-product-<productId>` (subscribed only on the product page): `offers.updated` (price/stock changed), `review.updated`, `qa.updated`.
- **Payloads are small** (`{ id, status, autoAt }`); the client **invalidates the matching TanStack Query keys** rather than trusting payload data. This keeps one source of truth (the API).
- Connection is opened only for signed-in users (plus the product channel) and closed on sign-out.

### 8.2 Jobs (Upstash QStash)

- Free plan (checked 2026-12-19: 1,000 messages/day, each retry counts as one). The server publishes with `@upstash/qstash` `publishJSON({ url: <SERVER_URL>/api/v1/internal/jobs/…, delay })`.
- Jobs: `advance` (§4.13), `expire-order` (§4.9). Both idempotent, both verify the signature (§6).
- **Driver interface** `JobDriver: qstash | local`. `local` (dev and tests) uses an in-process `setTimeout` calling the same handler, so no tunnel is needed locally; the unpaid orders' timers start again with the server. Tests call handlers directly.
- **Budget**: one order with 2 shipments costs ~1 expiry + 6 advance messages. 1,000/day ≈ 140 simulated orders/day. If the quota is hit, publish fails → the item keeps `autoAt = null`, the item simply stays in review (admins see "Waiting for an admin"), logged as a warning. An admin can always act.
- Fallback sweep: any admin opening the admin dashboard triggers `POST /admin/jobs/sweep`, which advances overdue items (`autoAt < now − 30 s`) — covers lost messages without a cron.

### 8.3 Other external services

| Service     | Use                                               | Driver / fallback                                                                                   |
| ----------- | ------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| MockGateway | card payments (Stripe template, PaymentIntents)   | `PAYMENT_DRIVER=mockgateway \| fake` (`fake` in tests: instant success)                             |
| Gmail SMTP  | auth emails only                                  | `MAIL_DRIVER=smtp \| console` (as inventory-app)                                                    |
| Vercel Blob | images                                            | `STORAGE_DRIVER=local \| vercel-blob` (as inventory-app)                                            |
| Gemini      | "Translate all", posts, voice, review summary     | `GEMINI_API_KEY` (none: no translations; owner, 2026-12-22: no fake translator)                     |
| Groq        | translations and review summary when Gemini fails | `GROQ_API_KEY`: asked when Gemini fails (429, timeout) or has no key; not voice (owner, 2026-12-22) |
| Nominatim   | geocoding                                         | server proxy + cache                                                                                |
| Pusher      | realtime                                          | `REALTIME_DRIVER=pusher \| noop` (`noop` in tests)                                                  |

---

## 9. Server

### 9.1 Tech stack

As inventory-app §8 (Node 26 locally, Express 5, TypeScript strict ESM, MongoDB 8 replica set + Mongoose, Zod, argon2, jose, Nodemailer, multer + sharp, pino, Vitest + Supertest + mongodb-memory-server), plus:

| Concern     | Choice                                                        |
| ----------- | ------------------------------------------------------------- |
| Realtime    | `pusher` (server SDK)                                         |
| Jobs        | `@upstash/qstash` (publish + `Receiver` for signature checks) |
| Translation | `@google/genai` (Gemini, JSON output)                         |
| Payments    | plain `fetch` to MockGateway (no SDK)                         |

### 9.2 Architecture

Same layering and folder layout as inventory-app §9: `routes → controller → service → model`, one folder per module under `src/modules/` (`auth`, `me`, `catalog` (categories, brands, attributes), `products`, `offers`, `search`, `cart`, `checkout`, `orders`, `payments`, `wallet` (accounts + ledger), `discounts`, `reviews`, `qa`, `votes`, `lists`, `visits`, `addresses`, `geo`, `notifications`, `requests`, `stores`, `withdrawals`, `simulation` (auto-process + jobs), `realtime`, `translate`, `settings`, `home`, `audit`, `admin`).

- **Services own the rules**; admin actions and auto-process jobs call the **same** service functions (§4.13).
- Side effects (Pusher publish, notifications, job scheduling) run **after commit** through a small `afterCommit()` helper; on Vercel they're handed to `waitUntil` like inventory-app's `after-response`.
- `src/app.ts` exports the app; Vercel's Express support runs it (as inventory-app §16.2).

---

## 10. Client: tech stack

As inventory-app §10 (Next.js App Router, React, TypeScript strict, Tailwind CSS v4, shadcn/ui primitives, TanStack Query, react-hook-form + Zod, nuqs, Vitest + Testing Library, Playwright for a few e2e smoke tests), plus:

| Concern  | Choice                                                                                                                                                                                                                                  |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| i18n     | **next-intl** (App Router, `[locale]` segment, `localePrefix: "as-needed"`: `/` = en, `/fa`, `/ar`, `/ckb`)                                                                                                                             |
| Realtime | `pusher-js`                                                                                                                                                                                                                             |
| Maps     | `leaflet` alone (client-only, dynamic import), no `react-leaflet`                                                                                                                                                                       |
| Charts   | Recharts (through shadcn's chart wrapper)                                                                                                                                                                                               |
| Carousel | Embla (shadcn carousel), RTL-aware                                                                                                                                                                                                      |
| Motion   | `motion` (as inventory-app §14)                                                                                                                                                                                                         |
| Fonts    | `next/font/local`: **Yekan Bakh** Regular (RTL text and every RTL number) and Bold (RTL prices) and **Rokh** Bold (RTL titles); files from `~/Desktop/yekan` and `~/Desktop/Rokh` → `client/app/fonts/`, `next/font/google`: Geist (en) |

## 11. Client: project structure

No `/src`. Alias `~/*` → `./*`. Folders required by the owner: `~/app`, `~/components`, `~/lib`, `~/modules`, `~/ui`, `~/widgets`, `~/views` (plus `hooks/`, `providers/`, `config/`, `messages/` as in inventory-app).

```
client/
├── proxy.ts                       # next-intl locale routing + optimistic auth redirects
├── i18n/                          # next-intl request config, routing (locales, default en)
├── messages/                      # en.json, fa.json, ar.json, ckb.json (short strings)
├── app/
│   ├── fonts/                     # YekanBakh-*.woff2 (converted from the owner's .ttf)
│   └── [locale]/
│       ├── layout.tsx             # <html lang dir>, fonts, Providers
│       ├── (store)/               # storefront shell: header, mega menu, footer
│       │   ├── page.tsx                    # home
│       │   ├── products/page.tsx           # list + filters (+ ?q search)
│       │   ├── categories/[slug]/page.tsx  # list scoped to a category
│       │   ├── brands/page.tsx             # brands index (§12.13)
│       │   ├── brands/[slug]/page.tsx
│       │   ├── categories/page.tsx         # all categories (§12.14)
│       │   ├── p/[id]/[slug]/page.tsx      # product detail
│       │   ├── deals/page.tsx
│       │   ├── stores/page.tsx             # stores index
│       │   ├── stores/[slug]/page.tsx
│       │   ├── compare/page.tsx
│       │   ├── cart/page.tsx
│       │   ├── checkout/{page,result/page}.tsx
│       │   ├── account/                    # user panel (sidebar shell, §12.6); inside the storefront frame
│       │   ├── [...rest]/page.tsx          # every unknown URL → not-found.tsx
│       │   ├── not-found.tsx               # 404 (§12.15)
│       │   └── error.tsx                   # error page with retry (§12.15)
│       ├── (auth)/                # login, signup, sign-in-code, forgot/reset password, verify-email
│       ├── seller/                # seller panel (§12.6)
│       └── admin/                 # admin panel (§12.7)
├── views/                         # one per page
├── widgets/                       # site-header, mega-menu, search-box, panel-sidebar, product-card-grid, filters-panel, buy-box, review-section, qa-section, checkout-steps…
├── modules/                       # feature domains: api.ts, queries.ts, schemas.ts, types.ts, components/
│   ├── auth/ catalog/ products/ offers/ search/ cart/ checkout/ orders/ wallet/ discounts/
│   ├── reviews/ qa/ lists/ visits/ addresses/ notifications/ requests/ stores/ seller/ admin/
│   └── realtime/                  # Pusher client, useChannel(), event → query invalidation map
├── components/                    # shared: page-header, data-table, empty-state, money, price-tag, countdown, rating-stars, l10n-field (EN + Translate all + locale tabs), image-uploader, map-picker, locale-switcher…
├── ui/                            # shadcn primitives (restyled, §14)
├── lib/                           # api-client, query-client, money, dates, numbers (locale digits), env, utils
├── hooks/ providers/ config/      # config/nav.ts: storefront menu, account/seller/admin sidebars
└── public/
```

Dependency rule as inventory-app §11.1: `app → views → widgets → modules → components → ui → lib`.

## 12. Client: pages

Every page has loading (skeleton), empty and error states, works in all 4 locales, and is responsive and **app-like on phones** (§14.4: bottom tab bar, top app bar, full-screen flows, bottom sheets, sticky action bars).

### 12.0 Design canvas: the approved UI (source of truth for looks)

Every approved screen, desktop and phone, lives on one **claude.ai design canvas artifact** (owner-approved 2026-12-14 as the design the app is built from):

- Link: https://claude.ai/artifact/4t7LcPEmqJ5taLALvQPDyF · slug `1f6e4116-3d97-43e4-9785-39f591fc2eae`. Files: `project/<Name>.dc.html` (one prototype per screen or state) and `project/canvas.json` (board titles and positions).
- **Every UI task opens the boards for its page first** (claude-artifacts tools: `list_files`, then `read_file` with the path; if the tools aren't available, ask the owner for an export) and builds the screen to match them: layout, sizes, spacing, copy, states and motion. The `.dc.html` files are **prototypes** (an HTML template + a small logic class with demo data): re-implement them with the app's stack and components (§10, §14), never copy their markup, class names or demo data.
- **Conflicts**: this PRD wins on behavior, data and API; the canvas wins on looks. If they disagree, ask the owner and fix the loser in the same PR.
- Board files per page (`Mobile…` = phone; `…Empty` = empty state):

| Page / area                     | Canvas files                                                                                                                                                                                                                                                        |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shell, card                     | `Header`, `ProductCard`, `Brand` (logo)                                                                                                                                                                                                                             |
| Home §4.21                      | `Main`, `MobileHome`                                                                                                                                                                                                                                                |
| Product list §12.3              | `Products`, `ProductsClothing`, `MobileProducts`, `MobileProductsFilters`                                                                                                                                                                                           |
| Product §12.4                   | `Product`, `MobileProduct`, `ProductCompareTray`                                                                                                                                                                                                                    |
| Review / question dialogs §14.7 | `ProductReview`, `ProductReviewEdit`, `ProductReviewDelete`, `ProductPosted`, `ProductQuestion`, `StoreReview`, `StoreReviewNone` + their `Mobile…`                                                                                                                 |
| Auth §12.9                      | `Auth`, `AuthSignup`, `AuthCode`, `MobileAuth`, `MobileAuthCode`                                                                                                                                                                                                    |
| Cart, checkout, result §12.5    | `Cart`, `CartEmpty`, `Checkout`, `CheckoutShipping`, `CheckoutPayment`, `CheckoutWallet`, `CheckoutChanged`, `CheckoutNewAddress`, `CheckoutSuccess`, `CheckoutPending`, `CheckoutFailed`, `CheckoutExpired` + their `Mobile…`                                      |
| User panel §12.6                | `Account` (component) and `Account*` boards + `Mobile…`, `…Empty`                                                                                                                                                                                                   |
| Seller panel §12.7              | `Seller` (component) and `Seller*` boards + `Mobile…`, `…Empty`                                                                                                                                                                                                     |
| Admin panel §12.8               | `Admin` (component) and `Admin*` boards + `Mobile…`, `…Empty`                                                                                                                                                                                                       |
| Stores §12.10                   | `Stores`, `Store`, `MobileStores`, `MobileStoresFilters`, `MobileStore`                                                                                                                                                                                             |
| Flash deals §12.11              | `Deals`, `MobileDeals`                                                                                                                                                                                                                                              |
| Compare §12.12                  | `Compare`, `MobileCompare`                                                                                                                                                                                                                                          |
| Brands §12.13                   | `Brands`, `BrandPage`, `MobileBrands`, `MobileBrandPage`                                                                                                                                                                                                            |
| Categories §12.14               | `Categories`, `MobileCategories`                                                                                                                                                                                                                                    |
| Not found / error §12.15        | `NotFound`, `ServerError`, `MobileNotFound`, `MobileServerError`                                                                                                                                                                                                    |
| Header states §12.1             | `HeaderGuest`, `HeaderSearch`, `HeaderSearchNone`, `HeaderMegaMenu`, `HeaderNotifications`, `HeaderNotificationsEmpty`, `HeaderMiniCart`, `HeaderMiniCartEmpty`, `HeaderAddress`, `HeaderAddressGuest`, `HeaderLanguage`                                            |
| Phone home states §14.4         | `MobileHomeSearch`, `MobileHomeSearchNone`, `MobileHomeAddress`, `MobileHomeAddressGuest`, `MobileHomeLanguage`, `MobileAccountGuest`                                                                                                                               |
| Auth link pages §12.9           | `AuthReset`, `AuthResetDone`, `AuthEmailChanged`, `AuthLinkExpired`, `MobileAuthReset`, `MobileAuthEmailChanged`, `MobileAuthLinkExpired`                                                                                                                           |
| Reviews & Q&A approval §4.15.1  | `ProductReviewInReview`, `ProductQuestionInReview`, `SellerReviews`, `SellerReviewsTab`, `SellerAnswer`, `SellerReviewsEmpty`, `AdminModeration`, `AdminModerationAnswers`, `AdminModerationRejected`, `AdminModerationEmpty`, `AccountQuestions` + their `Mobile…` |
| Emails §4.19                    | `Email` (sign-in code), `EmailPasswordReset`, `EmailConfirmChange`, `EmailOrderShipped`, `MobileEmailSignInCode`, `MobileEmailOrderShipped`                                                                                                                         |
| Toasts §14.9                    | `Toasts` (all scenarios + rules), `MobileToasts`, `MobileToastsBar`, `MobileToastsUndo`                                                                                                                                                                             |

- **Status (2026-12-15)**: every screen in this table is approved by the owner, including the 2026-12-15 round (header states, search, guest states, empty popovers, auth link pages, review/Q&A approval, emails, toasts).
- **Screens with no board** (any small state a board doesn't show) are built **following the canvas patterns**: the closest boards' layout, components, type, spacing, states and motion, on desktop and phone (owner decision 2026-12-15). No separate design round.
- Design changes happen on the canvas first; once the owner approves them they are written into this PRD (and `client/CLAUDE.md` for lessons) before or with the code.

### 12.1 Storefront shell

- **Header** (desktop, owner's header screenshots; white, one hairline under it, two rows, max width 1320px):
  - **Row 1 (64px)**: logo on the start side · search field right next to it (about 450px wide, pill-shaped, grey fill `#F6F6F7`, no border, search icon + "Search" placeholder; focus opens the §4.18 popover over it) · empty space · on the end side, icon buttons in this order:
    - **Signed in**: **language button** (the flag + the current locale code, `EN` / `FA` / `AR` / `KU`, §4.20; opens a small menu listing English, فارسی, العربية, کوردی, each with its flag and a check on the current one; picking one switches the URL locale and direction, and saves it to the profile when signed in) · bell (red dot when unread) · account button (person icon + a small rounded chevron-down, Hugeicons ArrowDown01, the same chevron family as the sliders, opens the account menu: name and email as plain text, then equal 36px rows, 13px, starting with Account (owner, 2026-12-19); every button of this group has a 36px hover fill) · cart icon, in the same group with no divider between them (count badge only when the cart isn't empty; hover opens the mini-cart).
    - **Signed out** (approved 2026-12-15, board `HeaderGuest`): language button (same as above) · a black **Sign in** button (`#0F1012`, white 13px/600 label, 36px tall like the buttons next to it (owner, 2026-12-19), 10px radius, a login icon whose arrow slides 2px on hover, no press effect, `aria-label` "Sign in or create an account") → `/login`, instead of the bell and the account button · cart icon (same group, no divider).
  - **Row 2 (44px)**: "☰ Categories" (bold, opens the mega menu, §4.21) · a short divider · quick links, each with a small line icon before its label, in grey: Flash deals (`/deals`, §12.11), Best sellers, Products (`/products`; owner, 2026-12-19), Brands (`/brands`, §12.13), Stores (`/stores`, §12.10) · a divider · "Sell on Vendora!" (no icon) · on the end side the delivery place:
    - **Signed in**: pin icon + "Deliver to {city}" in grey (opens the address sheet).
    - **Signed out**: an orange pill button, pin icon + "Choose address" (light orange fill `#FFF4E5`, orange text `#C2610C`).
  - **Header popovers** (approved 2026-12-15; each animates in and out, closes on Esc and outside click; phones use the same content as bottom sheets):
    - **Mega menu** (`HeaderMegaMenu`): opens from "Categories", aligned with the header content; top-level categories on the start side, the hovered one's sub-categories in columns. "All products in X" is above them and "Top brands in X" pills below. It opens on hover or click, and closes on Esc, on an outside click, on following a link or when the mouse rests anywhere outside it, the rest of the header too. The categories are tabs: the arrow keys move between them and Tab goes into the links. Motion (owner, 2026-12-19): the panel unrolls softly from under the header (0.6s) and rolls up to nothing in 0.22s, one grey highlight follows the mouse at once behind the category names (the content waits 80ms; names are grey and turn black when pointed at or active, never bold), and the old content fades out as the new columns rise in one after another.
    - **Notifications** (`HeaderNotifications`): latest 5, "Mark all as read", a gear button → notification settings, "See all"; empty (`HeaderNotificationsEmpty`): "No notifications yet" + "Order updates, answers to your questions and offers show up here."
    - **Mini-cart** (`HeaderMiniCart`): the lines, subtotal, "View cart" and "Checkout"; empty (`HeaderMiniCartEmpty`): "Your cart is empty", "Find something you like and it shows up here.", "Start shopping".
    - **Deliver to** (`HeaderAddress`): signed in, the saved addresses as radio rows + "Add address"; signed out (`HeaderAddressGuest`): "Pick your city to see prices and delivery times.", a city search, a compact city list and "Sign in to use your saved addresses ›". The list shows 6 cities (the chosen one always among them); the search covers all of them, by city or country, and shows at most 6, so the dialog never changes size. Opened before its list arrives, the dialog shows skeleton rows, then the list, the empty state or the error with "Try again"; the note about prices shows only above saved addresses.
    - **The chosen place** is remembered on the device for a year, in the cookies `deliver_city` (a guest's city id) and `deliver_address` (an address id). Signed in, with no choice or a deleted one, it is the default address; picking here never changes the default. A guest who picked a city sees the grey "Deliver to {city}" instead of the orange pill.
    - **Language** (`HeaderLanguage`): the plain flag list of §4.20.
    - **Search**: the §4.18 panel with suggestions.
  - No theme button in the header. The language button is in Row 1 (above); the footer also lists the languages. On phones the language and location buttons sit beside the bell in the home top bar (§14.4) and open bottom sheets.
  - Phones keep the §14.4 top bar + bottom tab bar instead.
  - Canvas reference: the "Shared header" board (signed-in state). Search focus **morphs the field into the §4.18 panel** and dims the page. "Categories" uses `--font-display`. The language button is 44px tall. Every icon button has a 44px hit area and an `aria-label`. The account, language and category menus work with the keyboard. In RTL (fa/ar/ckb) the header mirrors: logo and search on the right, icons on the left.
  - Acceptance: at 1440px the header matches the screenshots in both states, in English and Persian (RTL), and switching sign-in state swaps only the account button and the delivery place.
- **Footer** (white, hairline on top, max width 1320px). **Only real features and existing routes**: no Terms/Privacy/Help/FAQ/contact pages, no newsletter, no language picker (it's in the header).
  - **Trust row**: 4 equal items, each a 44px soft-red icon tile + bold title + one grey line, all backed by real features: Live order tracking (every shipment step by step, §4.13) · Refunds to your wallet (cancel any time before it ships, §4.12) · Reviewed listings (every new product is approved, §4.23) · Wallet or card (simulated, no real money, §4.10). Hairline under it.
  - **Main row** (4 columns): brand block (logo + wordmark, one-line pitch, **3 social icon buttons: GitHub, LinkedIn, Telegram**, outlined 36px, red on hover; URLs from `config/site.ts`, pointing to the owner's real profiles, since this is a portfolio project) · **Shop**: Flash deals `/deals`, All products `/products`, Best sellers `/products?sort=best-selling`, New arrivals `/products?sort=newest`, Compare `/compare` · **Your account**: Orders, Wallet, Lists, Addresses, Recent visits (`/account/...`; signed-out → sign in, then back) · **Sell on Vendora**: Become a seller (`/account/partner`, §4.23), Seller panel `/seller` (no commission note in the footer). Column titles in the display font; links grey, red on hover, never underlined.
  - **Bottom bar**: "© year Vendora · a portfolio demo: payments and shipping are simulated" · a "Back to top" pill on the end side.
  - **Phones**: the trust items as a swipe row of small cards, the three link columns as **accordions** (52px rows, chevron rotates), then the pitch and the 3 social buttons (44px), then the bottom note; 32px above the footer, 24px between its blocks, the 16px page edge.

### 12.2 Home `/`

§4.21. Hero carousel, category cards, flash deals with countdowns, recently viewed, rows, brands, stores.

### 12.3 Product list `/products`, `/categories/[slug]`, `/brands/[slug]`, `/deals`

Status (2026-12-13): the product list design, desktop and phone, is **approved by the owner** (canvas boards "Products list · no category", "Products list · in Men's Clothing", "Phone · Products", "Phone · Filters sheet"); with the home page it is the reference for the remaining pages. Owner decisions made on the way: categories stay a **single-category drill-down** (a multi-select checkbox tree was tried and rejected); every category has its own filter set (§4.17 table); state indicators such as active-filter chips and counts are **soft grey**, never bold or red; nothing inside the filters scrolls on its own.

On `/categories/[slug]` the category is in the path: picking another changes the path, clearing it leads to `/products`, and the other filters stay.

Breadcrumbs (§14.5), title + result count, sort tabs, filters sidebar (sheet on mobile) per §4.17, active chips, product card grid (§14.5).

### 12.4 Product detail `/p/[id]/[slug]`

Status (2026-12-13): the product page design, desktop and phone, is **approved by the owner** (canvas boards "Product" and "Phone · Product"); with the home page and the product list it is the reference for the remaining pages. Owner decisions made on the way: the title sits in its own full-width row; the action rail lives inside the photo box; variant pickers are minimal one-line swatches/pills with no layout shift; seller choice happens only in the buy box (sellers list = radio rows with store icons) and Add to cart only there, turning into a 4px-inset square-button stepper; a Continue button next to the phone stepper was tried and rejected; specs are one table; reviews/questions page from the server with skeletons (never "Loading…"), answers hang off questions as a visible tree; like = green, dislike = red, both animated like the heart; on phones nothing scrolls sideways except the photo slider; desktop gets a sticky summary buy box and a sticky reviews summary from Description down.

- Layout like the owner's image 9: gallery with a **vertical action rail** (wishlist, share, price alert, price history, compare, add to list) and a thumbnails row · title + the English subtitle when the UI is RTL · review/question chips · title, brand, category, rating + review/question counts (scroll links) · **variant pickers** · key specs as grey **spec tiles** (label + value, first 6) · **buy box**: price, discount, countdown, seller name + rating, warranty, ships-in, "Add to cart" (becomes the stepper; no separate qty field). Details below.
- **Desktop title row:** brand and category (grey badges with a chevron, the same on phones: 26px tall, 12px text; owner 2026-12-20) and the title (h1, 30px) sit in their own full-width row under the breadcrumb, above the gallery, details and buy box, so long titles never squeeze the details column. The title is the product's own and stays the same whatever variant is picked (owner 2026-12-20).
- **Wishlist heart** (rail on desktop, title line on phone) uses the same Favorites flow and animation as the product card (§4.6).
- **Desktop hero spacing:** the action rail (wishlist, share, price alert, price history, compare, save to list; 40px icon buttons) sits **inside the photo box** at its top-start corner, and the "Flash deal" badge at its top-end, so the rail takes no column of its own. Gallery column ≤360px (the photo box is kept small so the details get the room), thumbnails are fixed 56px squares in one row, details column flexes, buy box 312px.
- **Rating row** (desktop and phone): **one line on desktop**; on phones it **wraps** (no sideways scrolling): `★ 4.7 (5,128)` as plain text 12.5px (Plus Jakarta, grey count, `aria-label` "5,128 ratings"), then soft grey pill links `3,412 reviews ›` and `418 questions ›` (26px tall, 12px text, 13px icons, 6px gaps, `#F3F3F5`, hover `#E9EAED`, chevron slides 2px), and a lavender **"Review summary"** pill with the Hugeicons **AiMagic** icon (the AI icon everywhere AI content appears) (`#F1EEFD` / `#3F35A3`) that opens the AI review summary (§4.15).
- **Color picker:** round swatches only (28px button, 22px color dot, 4px white gap, 1px grey ring; selected = 2px red ring); the name shows in the label `Color: Desert Titanium ●` and as the swatch's `aria-label`/tooltip. The tick is always in the DOM and fades/scales in and draws (`stroke-dashoffset`), dark on light colors; `role="radiogroup"` + `role="radio"`. Nothing changes size when the selection moves.
- **Option controls stay minimal** (color, size, storage and every other variant unit): one line, the value only (storage pill 30px tall, 12px side padding, 12.5px/500, 8px radius, 8px gaps; group labels 13px/600; no price or second line; the price lives in the buy box). Border stays 1px; selected adds a red `inset` box-shadow ring, so the selection never shifts layout. Out of stock = disabled, grey fill, struck value, reason in the tooltip.
- **Key features:** minimal `<dl>`: heading row "Key features" with an "All specifications ⌄" link on the right; then a **3-column** grid (8px gaps) of soft `#F6F6F7` tiles (10px radius, 10×12px padding, no border), each a flex column: label (12px grey) over value (13px/600). Values use short forms; the specs table below holds the full wording.
- **Cart control sizes:** Add to cart / stepper are **44px** tall in the main buy box and on the phone's sticky bar, **40px** in the desktop sticky summary box; button text 14.5px/600 (14px in the summary box); stepper width 108px desktop, 100px summary box, 136px phone; quantity 15px/800.
- **Add to cart → quantity stepper:** the buy box (and the phone's sticky bar) shows only a full-width "Add to cart" button, with no quantity field next to it. Once added, the button is replaced in place (same height, both layers stacked and cross-faded with a slight scale, nothing moves) by a row: a compact stepper (sizes below) `[🗑/− qty +]` (white, 1px `#E4E5E8` border, 12px radius, **ink** icon buttons (8px radius) with a soft grey hover that are **square and inset exactly 4px on all four sides** (the stepper has a fixed height and 4px padding; buttons stretch to its height with `aspect-ratio: 1`), so the gap to the top, bottom and side borders is identical; only the trash at qty 1 is red with a soft red hover; the number in Plus Jakarta 800) and, beside it, **"✓ In your cart"** (a small green check circle) with the **"View cart ›"** link under it, pushed to the **end of the row** (stepper at the start, text block at the end, both right-aligned text in LTR). At quantity 1 the minus is a **trash icon** (Delete02, `aria-label="Remove from cart"`) that swaps with a spin/scale; pressing it removes the line and brings the button back. `+` stops at the offer's stock or per-order limit (`aria-disabled`, tooltip "Only N left from this seller"). The number slides up a little on each change. Cart lines are per offer (seller × variant), so switching seller or variant shows that offer's own state. API as §7: `POST /cart/items { offerId, qty }`, `PATCH /cart/items/:offerId { qty }`, `DELETE /cart/items/:offerId`.
- **Seller choice happens in the buy box; adding to cart happens only there.** The buy box shows the selected offer (default: the buy-box winner, §4.3): seller logo (Vendora's logo; third-party sellers without a logo get a grey tile with the Hugeicons **Store02** icon, never initials), name, Official badge, performance, warranty, shipping, returns, discount, price and stock. Its header link "N other sellers ›" and the "Other sellers from $X ›" row jump to the sellers table. The **sellers table has no add-to-cart buttons**: each row starts with a **radio button**, then the store avatar (36px: the seller's logo, or the grey Store02 tile) (same 20px radio as the filters: red fill and a white dot that springs in; native `<input type="radio" name="offer">` inside the row label, so arrow keys move between sellers), and the whole row is clickable (hover fill `#FAFAFB`, pointer). Each seller's meta line ends with a red **"View store ›"** link to `/stores/[slug]` (phone: its own line under the warranty). Selecting a row swaps the buy box content with a short fade/slide and scrolls the buy box into view. URL keeps the choice (`?variant=<id>&offer=<id>`; picking a variant clears the offer). On phones the seller row opens the full-screen sellers list, and choosing one returns to the product with that seller in the sticky bar.
- **Specifications** are **one table** (desktop and phone): a 1px `#EBEBED` border with a 12px radius; each spec group (Display, Performance, Camera, Battery…) is a `<tbody>` that starts with a grey `#F6F6F7` header row (`th colspan=2 scope=colgroup`, 13px/600); then rows of label (`th scope=row`, grey 500, 240px wide on desktop, 40% on phones) and value (ink); 1px `#F0F1F3` row lines; rows get a soft hover fill. Groups and rows come from the category's attributes (§4.17).
- **Stars** are always icons (Hugeicons Star, filled; on `#F5A524`, off `#E4E5E8`, 14px, 2px apart, `role="img"` with "N out of 5 stars"), never ★/☆ text. The review summary shows the score (Plus Jakarta 800) beside the stars and "5,128 ratings · 3,412 reviews".
- **Recommendation line** on every review (desktop and phone) is always colored, with its icon: "I recommend this product" green `#0F7A4B`, "I'm not sure" orange `#C2620A`, "I don't recommend this product" red `#C21B34`; 13px/500 (12.5px on phones).
- **Like / dislike** on reviews, questions and answers use the same `ReactionButton` as the heart (§4.6): the thumb pops softly with a slight tilt, a faint glow blooms and small filled thumbs burst out (thumbs up for a like, thumbs down for a dislike) with the same varied sizes, places and timings; the count slides up; no press effect besides the ripple. Liked = green `#0F7A4B`, disliked = red `#C21B34` (icon, particles and count). Undoing a vote doesn't animate; reduced motion = color only.
- **Your own posts in review** (§4.15.1, boards `ProductReviewInReview`, `ProductQuestionInReview` + `Mobile…`): a bordered card (12px radius) on top of the reviews or questions list: "Your review" + In review pill + Edit (end side), stars, title, text, and the grey note box. Only the author sees it.
- **Questions & answers:** the heading and its one-line description sit 4px apart, with "Ask a question" on the same row. **Answers hang off their question as a tree**: a clearly visible 1.5px `#C4C7CD` rail runs down from under the question icon, and each answer joins it with a rounded elbow (10px radius, `border-inline-start` + `border-bottom`, so RTL mirrors), ending 8px before the answer (name, role badge, date, votes, then the text). After the shown answers comes a quiet text button **"Show N more answers"** (grey, ink on hover) as a tree node, then the last node: **"Answer this question"**, a plain outline button (32px, 1px `#E4E5E8`, ink text with a pencil icon; never red), where the rail stops. No boxes or side borders around answers. **The rail is one continuous line** (owner rule 2026-12-15): it ends exactly where the last elbow starts, never per-row pieces and never past the last elbow; the last row (the Answer button) has a fixed height (44px desktop, 32px phone) with its elbow at the middle.
- **Paging, never load everything:** reviews, questions and each question's answers come from the server in pages with a cursor (`GET /products/:id/reviews?sort&cursor`, `GET /products/:id/questions?cursor`, `GET /questions/:id/answers?cursor`; §7). First load: 3 reviews and 2 questions on desktop (2 and 2 on phones), each question with its first 2 answers (1 on phones). A **"Show more reviews" / "Show more questions"** outline button (text only, no icon) (40px, centered on desktop, full width on phones) and the answers' "Show N more answers" node fetch the next page; while loading, the button steps aside and **skeletons shaped like the coming items** (review: stars, title, 2 text lines, footer; question: icon + line, answer lines; answer: 2 lines as a tree node) shimmer in its place, with a visually hidden `role="status"` "Loading more …"; then the real items fade and slide up 8px in their place. The button disappears when the cursor is exhausted. TanStack `useInfiniteQuery` per list.
- **Reviews summary column** (score, stars, histogram, Write a review) is **sticky** on desktop (64px from the top, under the section tabs) while the review list scrolls beside it.
- **Desktop lower area:** below the sticky section tabs, Description, Price history, Specifications, Reviews and Questions sit in a main column, with a **296px sticky summary buy box** on the right (`position: sticky`, 64px from the top so it clears the tabs; Similar products stays full width below). The box: red "Flash deal · ends in …" line (when on a deal) · 56px product thumbnail + title (2 lines) + color dot and name · seller (logo or Store02 tile), warranty, shipping between hairlines · discount pill + old price + price (Plus Jakarta 24px/800) · the same Add to cart / stepper as the main buy box (44px, shared state, so both always agree). It follows the selected seller and variant and fades on change. Description and Price history are stacked, each full width of the main column. Phones don't get this box (their sticky bottom bar does the job).
- **Other sellers** table for the selected variant (§4.3): one row per offer with a radio button, no add-to-cart (see "Seller choice" below).
- **Other sellers** table for the selected variant (§4.3).
- Tabs/sections: Description · **Specifications** (grouped table from attributes) · **Price history** chart · **Reviews** (summary + list + write) · **Questions** (ask + threads with answers, vote, "Answer") · similar products row.
- **Updates approved 2026-12-14**:
  - **Section tabs have icons** (desktop sticky tab bar): a 16px Hugeicons icon before each label, grey, red when the tab is active or hovered, like the store page tabs (§12.10).
  - **Price history chart** is a **smooth curve** (monotone cubic, never overshoots the data) with a soft red gradient area under it. Above it a stats row: Today · Lowest (green, with its date) · Highest · Change ("−8.7% since Nov 15"); phones show 3 stats and a 150px chart. Y axis uses round steps ($1,000, $1,050…), grid lines are hairlines. Hover (tap on phones) shows a vertical line, a dot on the curve and a dark tooltip above it (date + price); today's point pulses. Changing 30/90/180 days redraws the line left to right (clip-path, ~0.6s; none with reduced motion).
  - **Built in 5B**: the chart runs left to right in every language; a mouse, a finger or the arrow keys mark a day. The price now is the last point; a sold-out variant says "Last price" instead of "Today". The tabs show the sections that exist (Questions come with 5D). Descriptions draw paragraphs, `- ` lists and `**bold**`; anything else stays text.
  - **Built in 5D** (owner, 2026-12-20): the "N reviews ›" and "N questions ›" pills are always there, also at 0; the "Review summary" pill shows only when there is a summary (5G). Questions is the last section tab. Each question's own ⋯ menu holds Delete (a popover on desktop, a sheet on phones) with a confirm. The rail and the elbows are both 1.5px borders, since browsers round border widths and a 1.5px fill would come out thicker than the elbows; the rail starts 3px under the question icon, centred on it.
  - **Built in 5C**: tabs in the order Description · Price history · Specifications · Reviews (owner, 2026-12-20). Sort and star filter stay in the URL (`?reviews=newest&stars=5`): sort pills and a star select on desktop, two selects on phones. Phones show 3 lines of a review's text, then "Read more". There is no "See all N ›" on phones: "Show more reviews" does it. The AI "Review summary" pill and card came with task 5G (§4.15.2).
  - **Built in 5G** (owner, 2026-12-20): the "Review summary" pill comes first in the rating row, right after the score; the summary card sits at the top of the review list (after the histogram on phones, beside the sticky summary on desktop); the pill scrolls to it. Like/dislike sit at the **top end** of each review (beside the stars) and each question (beside its text), on phones too; on phones they are 32px tall with a 6px inset (their hover fits the icon and count). Under each review's stars and title (8L, owner 2026-12-22): the author's round photo (initials without one, 36px), beside it the name + Buyer badge and under them the date · variant · store. Questions and answers use the same author block (name + Seller/Admin/Buyer badge, the date under it), their text on its own line in normal weight, indented to start under the name; the answer button is 36px tall on desktop. On phones "Write a review" and "Ask a question" are small 36px buttons at the end of the section's title row, not full-width buttons below.
  - **Phone photo slider** is **4:3** (not square), so the title and price show sooner.
  - **Compare tray** (desktop): "Add to compare" in the action rail turns red when on and opens a tray fixed at the bottom centre: "Compare · Cell Phones · N products", the picked products' thumbnails (each with a ×) and empty dashed slots, a **"Compare N"** button (→ `/compare`) and "Clear".
  - **Review states** (§14.7): after posting, the review button reads **"Edit your review"**; edit and delete flows and the toasts are in §14.7.
- **Phone layout** (owner's mobile product image): top bar with close, search, cart, language and, signed in, the bell (owner, 2026-12-21; sheets as on the home bar), evenly spaced, over a hairline; a **full-width, edge-to-edge** 4:3 photo slider (one photo per screen, scroll-snap, no border or radius) with **slider dots under it** (6px grey dots, the current one stretches to an 18px ink pill with a .3s ease; they follow the swipe; the carousel has `aria-roledescription="carousel"` and each slide "n of N"); a red "Flash deal · N% left" strip when on sale; brand and category badges (as on desktop) with share and heart icons on the same line; the title (2 lines, expands) and the English subtitle; chip buttons `★ 4.5 (22)`, `21 reviews ›`, `9 questions ›`; the color picker as outline buttons (dot + name, a check on the selected one); "Specifications" as the same spec table as desktop (below), collapsed to its first rows with a fade and "See all ⌄" expanding it smoothly; the sticky bottom bar: **price block at the start** (discount pill + struck old price on a compact 18px line, 4px gap, then the price in Plus Jakarta 20px/800 with line-height 1; min 96px wide) and **"Add to cart" filling the rest at the end** (it becomes the quantity stepper in place; on phones the stepper alone sits at the end, without the "In your cart · View cart" text and without a "Continue" button (tried and rejected)); in RTL the sides mirror.
- **Phone sections, in order** (each 16px padded, separated by 8px `#F6F6F7` bands; **nothing scrolls sideways except the photo slider**): photos + dots · title block + rating row · variant pickers · **selected seller row** (logo/Store02 tile, name, performance, warranty, "+N sellers ›" jumps to Sellers) · **Specifications** (the spec table, label column 40%, collapsed to ~236px with a fade; "See all ⌄" expands it smoothly) · **Sellers** (count pill; cards with radio + store avatar + name/Official + rating·sales + warranty·ships + price; selected card has a red 1px border; choosing one updates the seller row and the sticky bar's price, stock limit and cart state) · "Seen it cheaper?" note · **Description** (3 lines with a fade, "Read more ⌄" expands smoothly) · **Price history** (segmented 30/90/180 days control, white thumb on grey track; the chart redraws with a short fade) · **Reviews** (big score + 5 stars + ratings count beside a compact 5-row histogram; the lavender **AI review summary** card (AiMagic icon) with "Written by AI from N reviews"; 2 reviews clamped to 3 lines with like/dislike; "Write a review" outline button; "See all N ›") · **Questions** (2 questions with the first answer and "+N more answers ›", like/dislike; "Ask a question" outline button; "See all N ›") · **Similar products** (2-column card grid, same as home's Best sellers).
- Live updates via `public-product-<id>`.

### 12.5 Cart and checkout

Status (2026-12-13): the cart, checkout and order-result designs, desktop and phone, are **approved by the owner** (canvas boards "Cart", "Cart · empty", "Checkout · address / shipping / payment / payment with wallet / cart changed at payment (409) / no address yet", "Order placed", "Confirming payment", "Payment failed", "Payment time ran out", and the matching "Phone ·" boards). Owner decisions made on the way: one step bar shows the whole flow on every page; line actions live in a ⋯ menu instead of a button row; the **discount code moved from the cart to the payment step** (Digikala logic); the price-change chips use trend icons; phone payment options put the radio at the end; text links "Change"/"View" are small with a chevron. 2026-12-14: on phones each store group's header shows the shipping pill ("Free shipping" / "$4.99 shipping") **right after the seller name** on the first line, and "Shipment N · Arrives …" uses the full width on the second line (never wraps); the cart's "No longer available · not counted in your total" note is a soft grey box that grows with its text.

- **Step bar** (cart, checkout and result pages): 4 steps **Cart → Address → Shipping → Payment** with Hugeicons ShoppingCart01, Location01, DeliveryTruck01, CreditCard in 32px circles (28px on phones), joined by 2px lines. Current step: solid red circle with a white icon and a 4px `#FDECEE` ring, label 600. Done steps: `#FDECEE` circle with a red Tick02, red line before them; on desktop they are clickable (Cart links to `/cart`, the others go back to that step). Upcoming: grey circle and label. Desktop: centered, max 760px (620px in the checkout header). Phone: labels under the circles (11px), under the top bar, hairline below.
- **Cart `/cart`** (header + step bar + "Your cart" title with an item-count pill):
  - Orange note at the top when any line changed ("Some items changed since you added them. Prices are updated, and unavailable items aren't counted in your total.").
  - One card per **store = shipment**: header with the store logo (Vendora logo, or the grey Store02 tile), "Sold by X" + Official badge, "Shipment N · arrival", and a fee pill ("Free shipping" green or "$4.99 shipping" grey).
  - **Line card** grid: image (112px, 88px on phones) top start; body (2-line title linking to the product, color dot + variant, warranty, one status chip); a **⋯ menu button** top end (menu: "Save for later", red "Remove from cart"; closes on outside click or Escape); under the image the **qty stepper** (108×40, 88×36 on phones; trash icon at qty 1, "+" capped by stock/10 with a tooltip); price block bottom end (discount pill + old price, price 18px 800, "$X each" when qty > 1). Unavailable lines: grey image, struck price, a "Remove" button in the stepper's place.
  - Status chips: **Price dropped from $X** (green, TradeDown icon), **Price went up from $X** (orange, TradeUp icon), **Only N left from this seller** (red text), **No longer available · not counted in your total** (grey).
  - Saved for later: 4-column grid of small cards with "Move to cart" (phone: list rows); "All in Favorites ›". Remove/save/move show a dark toast with **Undo** (5 s). No cart change shows the progress bar at the top of the page (owner, 2026-12-21): counts change at once, buttons show their own spinner.
  - Summary (sticky 340px aside): Items (N), Item discounts (red), Shipping (N shipments), Total 24px 800, "You save $X", **Checkout →** (a link to `/checkout`), fine print "Have a discount code? You'll add it at payment. Items aren't reserved until you pay.", and "Payments are simulated…". **No code field in the cart.**
  - Phone: top bar "Cart" + count pill; sections separated by 8px bands; a white bottom panel (total + "You save" + Checkout) above the floating tab bar, shown **only when the cart has items**.
  - Empty cart: icon circle, "Your cart is empty", one line, "Browse flash deals" button, then "Recently viewed" product cards (5 desktop / 2-column phone). No bottom checkout panel on phones.
- **Checkout `/checkout`** (one page, steps switch in place; minimal header: logo · step bar · language and, signed in, the bell (they replace "Secure checkout"; no search; owner, 2026-12-22); phone: top bar with back arrow + step title 20px + language and bell (no search; owner, 2026-12-22), an 8px band under the step bar, scrolling content, bottom bar with total + "You save" + one button; no tab bar):
  - **Address**: "Where should we deliver?" + "N of 10 saved" pill; saved addresses as **radio cards** (radiogroup, arrow/Enter/Space; selected = red 1px border + ring): label + Default tag, address line, name · phone, "Edit" button. Dashed "Add a new address" button (hidden at 10). No addresses → empty block (Location icon, "No saved addresses yet", "Add an address") and the add form opens at once; "Continue" stays disabled with the tooltip "Add an address first". The chosen address is the same one as the header's "Deliver to" (§12.1): changing one changes the other, and the default stands in until something is chosen.
  - **Address form** (desktop dialog 640px; phone full-screen screen with back arrow): map (§4.22) with "Search a street or place" on top, a center pin, "Drag the map to place the pin", and "Use my location" (fills country/city/street/postal and shows "Pin set. We filled in the address below…"); Label chips Home/Work/Other; Recipient name, Phone, Country (select), City, Postal code (optional), Street address, Apartment/floor/unit (optional); "Use as my default address" checkbox (on for the first address). Required-field errors under each field. Save adds or updates the address and selects it; Escape/Cancel closes. The pin is required. "Other" opens a field for an own label ("Parents"). A new address starts with the profile's name.
  - **Shipping**: "Deliver to {label}" card (location pin, the label in grey) with the address, and a "Change ›" link at the top in a column of its own; one card per shipment ("Shipment N of M", "Sold by X · N items", fee pill, green Calendar03 arrival line, 76px item thumbnails with a ×N badge and a name tooltip); a grey note for unavailable lines ("… is unavailable, so it isn't in this order. It stays in your cart.").
  - **Payment**: "How would you like to pay?" with two radio cards: **Vendora wallet** (Wallet01; balance; when the balance is below the total the card is greyed and disabled, with "Your wallet is $X short. Top up wallet" under it) and **Bank card** (CreditCard; "You'll pay on the secure test payment page. No real money."). Desktop: radio · icon · text · balance; phone: icon · text · radio at the end, balance inside the subtitle, one-line copy. Then the **Discount code** card (input + Apply; errors "Enter a code", "This code doesn't exist or has expired", "None of your items qualify for this code"; applied state "WINTER10 applied · −$X" with its scope and a remove ×). Then a review card, its links vertically centered: "Deliver to … Change ›" and "N shipments · N items / Arriving … View ›".
  - Sticky summary as in the cart plus the code row; button per step: "Continue to shipping", "Continue to payment", "Pay $X" / "Pay $X from wallet" (phone: "Continue" / "Pay $X"). Payment fine print: "After you pay, your items are held for 15 minutes. If payment doesn't finish in time, the order is cancelled and nothing is charged."
  - **409 CART_CHANGED** (§4.9): an alert dialog "Some items changed" listing each change with a thumbnail ("Price went up from $99 to $109", "Only 1 left. Quantity changed from 2 to 1"), the **new total**, and "Back to cart" / "Continue" (Continue applies the changes and returns to payment). "Continue to payment" on the shipping step checks the cart once more and shows the same dialog (7C). On phones it is a bottom sheet (§14.7).
  - Guest at checkout: sign in first (§12.9), then back to `/checkout`; the cart is merged (§4.8).
- **Result `/checkout/result`** (same minimal header; step bar all done on success, Payment current otherwise; centered column max 560px; phone: language and bell at the start of the top bar, close × at the end, actions in a bottom bar):
  - **Order placed**: green tick circle (pop-in), "Thanks, your order is placed", receipt line; a card with Order number, Paid (amount · method), Deliver to; a card listing shipments with arrival and thumbnails; "Track your order" + "Continue shopping".
  - **Confirming payment** (pending, verify call §4.9.7): spinner circle, "Confirming your payment", a 3-row checklist (order created ✓, payment sent ✓, confirming…); turns into Order placed by itself.
  - **Payment failed**: red × circle, "Your payment didn't go through… nothing was charged"; orange timer box "Your items are held for 13:12" (counts down to `expiresAt`); "Try again" + "Change payment method"; underlined grey "Cancel this order" → "Order cancelled" state.
  - **Payment time ran out** (expired): grey clock, explanation incl. "If money was taken after this, it goes back to your wallet"; "Back to cart" + "Continue shopping".

### 12.6 User panel `/account` (approved design 2026-12-13)

**Always fresh** (owner, 2026-12-22): every visit to a panel page asks the server again; what is already cached shows at once and updates in place (the account shell marks the person's queries stale on each panel route).

Desktop: a 272px start-side sidebar (avatar, name, email, edit button; a black wallet strip with balance + "Top up"; nav items with icon, label and red count badges or the wallet value; "Sign out" at the bottom) and the content column of white panels (title row + body). Phone: no sidebar; the **Account** tab opens the account home (below) and every page has the top app bar (back + title + one icon action). Routes: `/account` is the dashboard on desktop and the account home on phones, whose Dashboard row opens `/account/dashboard` (the same dashboard); the other pages are `/account/{orders,wallet,lists,visits,addresses,reviews,notifications,partner,profile}`. The order tiles open `/account/orders?tab=active|unpaid|delivered|cancelled`. Panels and cards that sit in the same row have equal heights (§14.6).

| Page                                | Content                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Account tab signed out (phone)      | `MobileAccountGuest` (approved 2026-12-15): a card with a user icon, "Sign in to Vendora", "See your orders, wallet and lists, and check out faster." and a black "Sign in or sign up" button, then a **Settings** group with the Language row (opens the language sheet). No bell in the top bar.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Account home (phone only)           | **iPhone-Settings style** on a light grey (`#F2F2F4`) page: a white rounded profile card (avatar, name, email, chevron → Profile), the black wallet card (balance, "Top up", "Transactions ›"), a card of 4 order tiles (In progress / Unpaid / Delivered / Cancelled with count badges), then grouped white cards (14px radius, 16px from the screen edges) with a small grey group title above: **Shopping** (Dashboard, Orders, Lists, Recent visits, Addresses, Reviews & questions) and **Account** (Notifications, Become a partner, Profile & security, Language with its value). Each row: 30px black rounded-square icon tile, label, red badge or grey value, light chevron; **full-width hairline dividers**. "Sign out" is its own card with centred red text.                                                                                                             |
| Dashboard / Overview                | "Hi, {first name}" + "Member since"; desktop: wallet card + "My orders" tiles; **Active orders**: one block per order (number, "Placed {date} · N shipments", Details ›) with one row per shipment: thumbnail, first item name ("+N more"), "{store} · **{status}** since {time}", and a mini 4-icon stepper (28px icons joined by short lines: done = soft red, current = solid red, to do = grey); "Nothing on the way" empty state; Recently viewed (4 product cards); "Sell on Vendora" banner. On phones the same page opens from the Dashboard row (no duplicate wallet/tiles).                                                                                                                                                                                                                                                                                                  |
| Orders `/account/orders`            | tabs with counts: Active / Unpaid / Delivered / Cancelled; search by number. Order card: status pill, number, date, total, Details ›; one line per shipment ("Shipment 1 from Vendora: sending") + payment line; thumbnails (×qty); Unpaid: "Pay $X" + "Cancel order"; Delivered: "Write a review". Phone card header: status + Details on row 1 (Details at the end, in line with the total), number + total on row 2, date under them; on phones every order, the first one too, is its own white section under an 8px grey band, as the dashboard's sections (owner, 2026-12-22).                                                                                                                                                                                                                                                                                                   |
| Order `/account/orders/[id]`        | per-shipment card "Shipment 1 of 2 · {store}" with a status pill and the 4-step **status stepper** (paid → checking → sending → delivered), each done step with its time on one line ("Dec 13, 08:30"); from `sending` on, a **tracking row** ("Tracking number VX4829103377 · Vendora Express" + Copy, §4.13.1); items; footer "You can cancel until it ships." + "Cancel shipment" (reason dialog) or "On its way, so it can no longer be cancelled."; delivery address; payment (card payments refund to the wallet); summary. **No "updates every Xs" notice** (§4.13). Unpaid orders: hold countdown, retry payment, cancel order.                                                                                                                                                                                                                                                |
| Wallet                              | the black balance card (desktop: it grows so the left column — balance card + Last 30 days — is exactly as tall as the Top up panel; phone: full width; content: balance, "Pay for orders in one tap. Refunds land here.", "No withdrawals for buyers") with a **Last 30 days** card under it (Topped up / Spent / Refunded, from the ledger); "Top up" panel (Amount field with label, quick chips $10–$250, black button, test-payment note, $1–$10,000); Transactions: segmented filter (All / Top ups / Payments / Refunds) + period select; desktop table (description, date, amount, running balance), phone list.                                                                                                                                                                                                                                                               |
| Lists                               | grid of list cards (2×2 product mosaic, name, "Default" pill, count, ⋯ menu: rename / delete); black "New list" button in the title row → list page: product grid with "Move" (to another list, sheet) and a trash button per item; empty cells are filled white so the grid has no grey gaps.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Recent visits                       | product cards grouped by day (Today / Yesterday / date), a "Remove" strip under each card, "Clear all" (7 days, 20 max).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Addresses                           | minimal cards: label + "Default" pill + ⋯ menu (Edit / Set as default / Delete), the address line, "name · phone"; black "Add address" button in the title row; add/edit in a large dialog with the map (§4.22).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Reviews & questions                 | tabs Reviews / Questions with counts; review cards (product, stars, date, Buyer badge, title, text, likes, Edit / Delete); each post shows its state pill: **In review**, **Rejected** (with the admin's reason) or **Hidden** (with the reason) (§4.15.1); questions with their answers (your pending answers marked In review).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Notifications                       | tabs All / Unread / Settings; category chips (phones: one sideways-scrolling row that brings the chosen chip into view, owner 2026-12-22); unread rows tinted with a red dot; "Mark all as read"; settings tab with category toggles.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Become a partner `/account/partner` | full-width cards (icon, title, one line, action) with 3 check-mark points; state box per card (§4.23); the seller form opens in a dialog.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Profile & security                  | Approved 2026-12-22 (8L, boards `AccountProfile`, `MobileAccountProfile`, `ProfileV2Edit`, `ProfileV2Email`, `ProfileV2Sent` + `Mobile…`): three panels. **Profile** (photo or initials, name, one line, "Edit profile" → a `ResponsiveDialog` with the photo upload and Full name). **Sign-in & security** (one list of hairline-divided rows, the Notifications-settings pattern: Email with Verified beside the title → "Change" opens the Change email dialog, then "Check your inbox"; Password → the password dialog, or "Set a password" by email; Google; Telegram; each row an icon tile, title, value and one button). **Where you're signed in** (session rows, "Sign out others" in the panel header). No language field (the header's language button sets it). Phone: full-width white sections split by 8px grey bands, like the other panel pages (owner, 2026-12-22). |

### 12.7 Seller panel `/seller` (approved design 2026-12-14)

Status (2026-12-14): the seller panel, desktop and phone, is **approved by the owner** (canvas component `Seller.dc.html` with the "Seller ·" and "Phone · Seller" boards, plus the "Empty states · new store & new buyer" rows; the same round re-approved the user panel, cart and checkout fixes). The shell is the user panel's (§12.6): a 272px sidebar on desktop (store logo/initials, name, rating or "New store · no ratings yet", the black Available + Withdraw strip, nav with count badges, "Back to my account"); on phones an app-like menu page, every page full screen with a back arrow. Owner decisions made on the way:

- **Phone full-screen flows** (new-product wizard, sell a product's offer form, every form) hide the tab bar and pin their actions to a **fixed bottom bar** (§14.6); nothing floats mid-page and no field hides under the bar.
- **Dashboard**: 7 / 30 days segmented control; 5 KPI cards; sales bar chart with hover; low stock and latest shipments. A new store opens with the **"Get your store ready"** checklist (sell your first product, finish your store page, bring your first buyers) and honest zero states (§14.6 empty states).
- **Sell a product**: idle search state with "Try" chips → hits (sellers count, "from" price, "You sell N of M") → pick variants and fill one offer per variant; "Not in the catalog yet" → **Create a product**: a 7-step wizard (Category, Details, Colors / Variants, Photos, Description with Translate all, Offers, Review + duplicate check). The category picker loads the whole admin tree (search, breadcrumbs, folders, leaf radios); sellers never create categories. Number specs show the unit and range and are validated; sizes are chips from the category's size chart; colors are free (name + hex, "Add a color"); variants = colors × sizes (§4.2). Photos use the multi-file uploader (§14.6, §14.8).
- **My offers**: status tabs with counts, search, desktop table / phone rows; status pills (Paused…) sit on the row's text line, never alone.
- **My products**: Submissions and Edit suggestions tabs, each with its own empty state.
- **Shipments**: Active / Delivered / Cancelled tabs and a detail page with the next-step action; a tracking number is entered **before** "Mark as sending"; with Auto-process on, steps move by themselves (§4.13).
- **Earnings**: black Available card with Withdraw, Pending / Lifetime net / Commission paid, withdrawals list, and the ledger with All / Available / Pending tabs (equal-width on phones).
- **Discount codes**: list + form dialog; scope pickers are searchable multi-selects (shadcn `Popover` + `Command`); "Announce to buyers" sends it once to the store's past buyers with promotions on (§4.14.1).
- **Store settings**: a store card on top like the Profile card (logo or initials, name, read-only store link with copy, "Edit store" opening a dialog with the logo uploader and name, saved on its own), then business type, **Returns** (chips: No returns · 7 days · 14 days · 30 days, default 14; hint "Buyers can return a delivered item within this time. Shown on your store page and on every offer.", `Store.returnDays`), L10n description with Translate all, contact and address; "Save changes" sits **at the top** in the title row next to "View store page" on desktop (phones: the top bar's save action), enabled only when something changed.
- **Updates approved with the admin panel (2026-12-14)**:
  - **Withdraw is disabled at $0** available (button and sidebar strip), with the tooltip reason (§14.6).
  - **Sell a product**: "Publish" sits **at the top** of the form (title row, desktop); phones keep the fixed bottom bar.
  - **Add a color**: sellers can't type any color into the variant list. "Missing a color? **Add a color**" opens a dialog: chips of **colors already on Vendora** (from the database, minus those on the product), then "or add a new color": a name input + a color picker + a hex input, and the note "An admin checks new colors before buyers see them."
  - **My offers rows never switch into an edit mode**. Price, sale and stock are edited in the offer **dialog** (opened from the row's ⋯ menu → Edit); only stock has an in-row shortcut: a **− / + stepper** (28px grey squares, − disabled at 0) that saves at once. Columns: Product · Price · Stock · **Stock status** (In stock / Low stock / Out of stock) · **Status** (Active / Paused) · ⋯.
- **Reviews & questions** (approved 2026-12-15, boards `SellerReviews`, `SellerReviewsTab`, `SellerAnswer`, `SellerReviewsEmpty` + `Mobile…`, §4.15.1): tabs **Questions** / **Reviews** with counts and a search field.
  - Questions: a segmented filter Unanswered / Answered / All and a product dropdown; each question with its product, asker, date and answers; **Answer** opens the answer dialog (§14.7); the store's own pending answers show the In review pill.
  - Reviews: a segmented filter **All / 5 stars / 1–4 stars** and the product dropdown, **both 38px tall in one row** (40px on phones); a rating summary (average, stars, count, histogram); review cards: product line, name + Buyer badge with the date on the end side, stars + "Bought {variant}" (buyers only), title + text, footer "N found it helpful" + **Report**.
  - **Report** opens a dialog with reasons ("Rude or abusive", "Spam or ads", "Not about this product", "Other" + note); the post stays up until an admin acts.
- **Selects** everywhere are the shadcn dropdown (portal, never clipped by dialogs; bottom sheet on phones).

| Page                | Content                                                                                                                                                                                                                                                                                                       |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dashboard           | KPIs (sales, net earnings, pending, orders, rating), sales chart, low-stock offers, latest shipments                                                                                                                                                                                                          |
| Sell a product      | catalog search → pick product → pick/add variants → offer form per variant; or "Create a new product" wizard (category → specs (dynamic from attributes) → variants → images → EN text + Translate all → offers → duplicate check → submit)                                                                   |
| My offers           | table: product, variant, price, sale, stock, stock status, status; edit in a dialog from the ⋯ menu, − / + stock stepper in the row; bulk actions; paginated                                                                                                                                                  |
| My products         | submitted products with status (pending "In review", no countdown (§4.13), approved, rejected + reason, edit & resubmit), edit suggestions                                                                                                                                                                    |
| Shipments           | table + detail (timeline, items, net/commission breakdown) with the **next-step action**: "Start checking", "Mark as sending" (tracking-number dialog, prefilled), "Mark as delivered"; edit the tracking number while sending; cancel while paid/checking. no auto-process hint (§4.13); changes arrive live |
| Earnings            | balances, ledger, withdraw, withdrawals list                                                                                                                                                                                                                                                                  |
| Discount codes      | CRUD (scoped to own store)                                                                                                                                                                                                                                                                                    |
| Store settings      | name, logo, description (L10n), contact, address; link to the public store page                                                                                                                                                                                                                               |
| Reviews & questions | approved reviews and questions on the store's products; answer, report (§4.15.1)                                                                                                                                                                                                                              |

### 12.8 Admin panel `/admin` (approved design 2026-12-14)

Status (2026-12-14): the admin panel, desktop and phone, is **approved by the owner** (canvas component `Admin.dc.html` with the "Admin ·", "Phone · Admin" and "Admin · empty" boards). The shell is the seller panel's (§12.7): the 272px sidebar (Admin panel + name, the black Auto-process strip with its interval and "Change", nav with count badges for the waiting queues) and white content panels; on phones an app-like menu page, every page full screen with a back arrow. Every page opens with a title and one line saying what it is for (e.g. Stores: "A suspended store's offers leave the store; its owner sees the seller panel read-only."; Finance: "Every number comes from the ledger."). Owner decisions and lessons from the review rounds:

- **Dashboard**: KPI cards, "Sales across Vendora" (GMV per day) chart, **Waiting for you** (requests, submissions, suggestions, withdrawals with counts, each a link to its queue), Top stores and Commissions by store. With no data: KPIs say "No sales yet" / "No ratings", never fake zeros or "−0".
- **Review queues** (Products in review, Edit suggestions): Now / Suggested side by side (suggested tinted green), Approve (black) + Reject (outline, asks for a reason); an amber **"Auto-approval in m:ss"** dot pill only while Auto-process is on (§4.13). Product review shows the duplicate check, specs, colors and description.
- **Reviews & Q&A** (approved 2026-12-15, boards `AdminModeration`, `AdminModerationAnswers`, `AdminModerationRejected`, `AdminModerationEmpty` + `Mobile…`, §4.15.1): tabs **Reviews / Questions / Answers** with pending counts, a status filter **Pending / Approved / Rejected / Hidden** and search. Each item: product, author (+ Buyer / Seller badge), date, the post (stars and title for reviews; the question for answers), open seller reports, and the amber "Auto-approval in m:ss" pill while auto-process is on. Pending: **Reject** (outline) + **Approve** (black), both 36px tall; Reject asks for a reason (presets per type + free text). Approved: **Hide** (asks for a reason); Hidden: **Show**; Rejected shows the reason.
- **Products** (10C, owner 2026-12-24): search and an "Added by" filter share the tab row (phones: one row, search + 136px select); every action (approve, hide, show, a color's decision, saving an edit) asks in a confirm dialog first, and its toast has **Undo**, except merge and rejecting a seller color, which can't be taken back.
- **Clickable rows** (owner rule 2026-12-15): every table whose rows open a page ends with a grey chevron column (`#B9BBC1`; on row hover it turns black and slides 3px), so the row reads as clickable. Users can be given another role or deactivated on the user detail page.
- **Settings**: the **"Save changes" button sits at the top** in the title row on desktop (with "Saved" / "Unsaved changes" text next to it); on phones it is the fixed bottom bar (§14.6). Enabled only when something changed. A **"Vendora store"** section ("Vendora sells like any other store; these are its store settings.") holds the same store settings sellers have, starting with the **Returns** chips (§12.7); approved 2026-12-14: **Vendora acts like any other seller**, so every store setting a seller has, admins set for Vendora.
- **Home content**: banner rows with thumbnail, title, an on/off switch and a ⋯ menu; drag to reorder. On phones the row is thumbnail (92×56) + one-line title + switch (label visually hidden) + ⋯.
- **Phone filters**: search and one select share **one row** (search grows, select 136px, both 44px tall); with two selects (Orders → Shipments: store and status), search has its own row and the two selects share the next. Owner, 2026-12-24: the Orders and Shipments tables also filter by status, and phone rows that open a page end with a chevron, as desktop rows do.
- **Empty states for every page** (§14.6): queues ("Nothing waiting"), orders, products, brands, categories ("Start the tree"), Vendora offers, codes, moderation, banners, audit log, withdrawals, ledger, top stores and commissions; a fresh install shows only the admin's own user and the Vendora store (with "No ratings").
- Row selection, row ⋯ menus, the outlined dot badges, the Edit-in-menu rule, pagination and the panel width are the shared panel rules of §14.6.

| Page                  | Content                                                                                                                                                   |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dashboard             | GMV, revenue, commissions, orders, new users, waiting queues (requests, submissions, suggestions, withdrawals) with counts, charts                        |
| Orders                | orders and shipments tables, filters; detail read-only (status, timeline, tracking number); Vendora shipments have the seller actions (§12.7)             |
| Catalog → Products    | all products, status tabs (Pending queue first), create/edit (same wizard), approve/reject, hide, **merge** dialog (pick target, preview mapping)         |
| Catalog → Suggestions | diff view, approve/reject                                                                                                                                 |
| Catalog → Categories  | tree with drag reorder; **attribute builder** (add attribute, type, options with color pickers, flags: required / filterable / variant / identity, group) |
| Catalog → Brands      | CRUD                                                                                                                                                      |
| Vendora offers        | the seller offers page for the platform store                                                                                                             |
| Requests              | seller, admin and close-store requests, approve/reject with reason                                                                                        |
| Users                 | search, role, status, detail (orders, wallet, store)                                                                                                      |
| Stores                | list, suspend/activate, detail                                                                                                                            |
| Discount codes        | platform codes CRUD, usage stats, announce                                                                                                                |
| Reviews & Q&A         | approve / reject (reason) pending reviews, questions and answers; hide / show approved ones; seller reports (§4.15.1)                                     |
| Finance               | summary + charts, ledger explorer, withdrawals queue, adjustments                                                                                         |
| Home content          | banners                                                                                                                                                   |
| Settings              | **Auto-process** switch + interval (seconds), commission rate, shipping fee, free-shipping threshold, payment timeout; "Reset demo data"                  |
| Audit log             | filterable list                                                                                                                                           |

### 12.9 Auth pages `/login`, `/signup`, `/sign-in-code`, `/forgot-password`

Status (2026-12-13): the auth pages, desktop and phone, are **approved by the owner** (canvas boards "Sign in", "Sign up", "Sign-in code", "Phone · Sign in", "Phone · Sign-in code"). Flow and rules as §5.

- **Desktop** is one screen tall and **never scrolls the page** (`height: 100vh`, `overflow: hidden`). Two equal halves:
  - **Left: the store panel**, edge to edge (touching the top, bottom and start edges, no radius, no gap), `#D61F3A`. Its content sits **56px from the edges**: the **dark logo** (`#0F1012` tile with the white V and dot) + dark "vendora" wordmark at the top (48px from the top), and at the bottom the headline "Everything you love, from stores you trust." (display font 40px/1.05, 700, max 480px wide), one line "One cart for every store on Vendora. Follow each shipment live, and get refunds straight to your wallet." (15px, white at 88%, max 440px), and 3 white-on-16%-white pills (32px, 13px text, 16px icons): Live order tracking (DeliveryTruck01), Refunds to your wallet (Wallet01), Reviewed listings (CheckmarkBadge01).
  - **The tile wall animation is fixed: keep it exactly as approved, with the same drawn product tiles and the same data. Never replace it with real product photos, store images or other data.** The wall is `aria-hidden`, positioned `top: -18%; bottom: -10%; left: 22%; right: -30%`, rotated `-12deg`, 3 equal columns with 16px gaps, masked `linear-gradient(#000 30%, transparent 72%)` so it fades out before the text. Each column holds 4 tiles repeated twice for a seamless loop and moves forever: column 1 up in 48s, column 2 down in 56s, column 3 up in 64s (`linear`, translate between `0` and `calc(-50% - 8px)`); no animation with reduced motion. A tile is white, `aspect-ratio: 5/6`, 22px radius, 12px padding, shadow `0 18px 40px -18px rgba(80,6,18,.55)`; it shows a line-drawn Hugeicons product (62% size, stroke `#2A2D33` 0.8, fill = the tile hue at 16%) and a price row (Plus Jakarta 15px/800) with an optional red discount pill. The 12 tiles, in order (column _c_ takes tiles 4*c* to 4*c*+3): SmartPhone01 `#C9A27E` $1,049 −13% · Headphones `#2C3E5A` $298 −25% · SmartWatch01 `#3C3F44` $329 −18% · Laptop `#2F3A4C` $899 −18% · Camera01 `#1E1F22` $679 −15% · GameController03 `#9E1B2A` $54 −27% · Speaker01 `#1D4ED8` $99 −23% · ShoppingBag02 `#D61F3A` $64 · Coffee01 `#7A4A2A` $39 −20% · Book02 `#2F5BD3` $18 · Sofa01 `#8A8D91` $549 −12% · TShirt `#E8891A` $24 −30%. The tile data is static, not loaded from the API.
  - **Right: the form**, no card or border, 400px wide, centered in its half. Top row: "‹ Back to store" link at the start, the language button at the end. Titles 30px display font; on the code and forgot screens a back arrow sits above the title.
- **Phone** (no store panel): top row with the logo on the start side and the language button on the end; then title, description and fields; then the "or" line and the social buttons in the content; the **primary button pinned at the bottom, full width**, with the "New to Vendora? Create an account" / "Already have an account? Sign in" line under it. The pinned bar is a normal flex item at the bottom of the screen (not absolutely positioned inside the form); the content above it scrolls.
- **Fields**: 48px inputs with a leading icon, 10px radius, red focus ring, red error ring + message under the field with an alert icon; password show/hide eye button. Sign-up password: **4 strength bars spanning the full field width** (each a quarter, 6px gaps, 4px tall), with the strength word (Weak/Fair/Good/Strong in red/orange/green) on the end of the "Password" label row; hint "Use 8 or more characters with a mix of letters and numbers."
- **Social sign-in**: "or" divider, then Google and Telegram side by side (sign-up: only "Sign up with Google", full width), 44px outline buttons using the **real brand logos** (the 4-color Google "G" and the blue Telegram circle; the one exception to the Hugeicons-only rule, §14.1). Telegram has a tooltip: "For accounts that connected Telegram in their profile".
- **Sign-in code**: "Check your email" + masked address (`yo•••@example.com`) + "Change email" link; 6 separate digit boxes (58px tall, Plus Jakarta 22px/700; typing moves forward, Backspace goes back, arrows move, pasting fills all); "Resend code in m:ss" timer (60 s) that turns into a "Resend code" link; "Expires in 10 minutes"; "Verify and sign in" is `aria-disabled` with the tooltip "Enter all 6 digits" until complete; a wrong code shakes the boxes and says "That code is wrong. N tries left." Under the form a grey note: "Didn't get it? Check your spam or junk folder, or wait a minute and resend." (no demo text: real email delivery is used).
- **Forgot password** never reveals whether the account exists ("If an account exists for …, a reset link is on its way. It works once, for 30 minutes."). Success screens use a green check (sign-in) or red mail tile (reset) that pops in.
- **Link pages** (approved 2026-12-15, boards `AuthReset`, `AuthResetDone`, `AuthEmailChanged`, `AuthLinkExpired` + `Mobile…`): **Set a new password** (whose account it is with a masked email, new + repeat, strength bars, "Save new password"), **Password changed** (green check, "Sign in"), **Email changed** (the confirm link from §4.19, "Continue"), **Link expired** (used, replaced or older than 30 minutes; "Send a new reset link"; shown as soon as the link is opened). On phones their buttons sit in the bottom bar like the other auth screens. Signed-in people can open `/forgot-password` too (the other auth pages send them away), so "Send a new reset link" always works.
- Buttons show the spinner while waiting (§14.1); in the Google and Telegram buttons it takes the logo's place and the name stays; steps change with a short fade/slide.

### 12.10 Stores `/stores`, `/stores/[slug]` (approved design 2026-12-14)

Status (2026-12-14): approved by the owner (canvas boards "Stores list", "Store page · Pixel Harbor", "Phone · Stores", "Phone · Stores filters sheet", "Phone · Store page", the home "Popular stores" section and the "Review & question dialogs" row).

- **Store card** (home slider, stores index; one component): white card, hairline border, 16px radius, **start-aligned profile card** (no cover image, no product tiles, nothing centered):
  - header row: 52px logo tile (the logo; without one a **grey `#F0F0F2` tile with ink initials**, never a random color: two words → first letters, a camelCase word → its capitals, else the first 2 letters; Vendora: red tile with the white V) · name (links to the store, ellipsis) + "Official" outlined dot pill for Vendora · under it a pin icon + city, country;
  - bio, 2-line clamp, full width;
  - stats row over a hairline: ★ rating + "N ratings" (k-format from 1,000) · Sales · Products;
  - actions: "View profile ›" (dark, fills the row) and the **like button**: a plain heart icon + count, no box; liked = red filled heart with a small pop and particles (off with reduced motion). Signed out → sign in, then back.
  - hover: border darkens + soft shadow, no lift or tilt.
- **Stores index `/stores`**: the product-list layout (§12.3): title + "N stores" + a "Search stores by name" field; sidebar filters: **What they sell** (top categories, counted against the other filters), **Location** (countries, searchable, top 5 + "Show all"), **Store rating** (Any · 4.5 & up · 4 & up), **Store type** (Official · Company · Individual chips), **Deals & delivery** switches (Has deals now · Ships within 1 day); active-filter chips; sorts **Most popular** (default) · Most liked · Top rated · Most products · Newest; 3-column card grid with infinite scroll and "You've seen all N stores"; empty state "No stores match these filters". Phone: title row, search field, Filters/Sort buttons, quick chips (Has deals now · 4.5 stars & up · Ships within 1 day), one card per row, the filters full-screen sheet.
- **Store page `/stores/[slug]`**: breadcrumb Home › Stores › name.
  - **Header**: 112px logo tile (phone 72px), name (display font 34px) + business-type outlined dot pill ("Official" for Vendora), bio, meta line (pin + city, country · calendar + "Member since March 2020"); on the end side **Like** (outlined button, only "♡ 4,410" on desktop, with the word "Like" / "Liked" on phones; liked = soft red; the count is written in full and its digits roll when it changes, as on the deals clock; owner, 2026-12-20) and Share.
  - **Fact tiles** (replace the old About tab): 6 grey `#F6F6F7` tiles, each icon + label, a big display-font value and one grey line: **Rating** "4.7 / 5" with "Excellent · 3,860 ratings" (a button that opens Reviews) · **Sales** "21.3k, orders delivered" · **Products** "412, for sale now" · **Likes** (live) · **Shipping** "1 day, ships from {city}" (`stats.shipsInDays`) · **Returns** "14 days, to return a delivered item" from `Store.returnDays` ("No returns" when 0). Phone: a swipe row of 140px tiles (rating 176px).
  - **Tabs with icons** (red underline; icon grey, red when active): **Products** (box icon, count) = the product list of this store's offers with the normal filters and sorts (no Seller filter) plus "Search in {store}"; **Reviews** (star icon, count) = sticky summary (average, stars, 5–1 bars, **"Write a review"**, the note "The store rating is the average of buyers' reviews of products they bought from {store}.") and the buyer reviews (stars + title, body, name + Buyer badge + date, "Bought: product · variant" on the end side), "Show more reviews". No About tab.
  - Phone: top bar (back to Stores, store name, a search icon that opens the "Search in {store}" field in the bar), the header stacked, full-width Like + Share, the tile row, tabs; Filters/Sort and quick chips live inside the Products tab.

### 12.11 Flash deals `/deals` (approved design 2026-12-14)

The product-list page (§12.3) with a **plain red hero** on top (flat `#D61F3A`, 20px radius, no decorative circles or gradients): "Flash deals" (display font), one line, "N deals" and "Up to N% off" pills, and "Next deal ends in" with the day/hr/min/sec boxes of the home band (§4.21). The list holds only offers with an active sale that ends within 7 days (the same deals as the home band, §4.21), one per product; sorts **Biggest discount** (default) · **Ending soon** (Timer icon) · Best selling · Lowest price · Newest; cards show the sold bar (§14.5). Phone: the hero shrinks to a title + timer block, and the quick chip "On sale" becomes **"50% off or more"** (hidden while no deal is that big).

The home band's timer shows the same next end as this page, even when that deal isn't one of its cards (owner, 2026-12-20). The band's numbers are about all deals; the count by the title follows the filters. When a sale ends the page asks the server again: the card leaves, or stays with its next sale (§18.3), and the counts and the next end follow. An ended card also leaves by itself after 8 seconds without an answer. Without any deal the pills and the timer close and the list says "No deals right now".

### 12.12 Compare `/compare` (approved design 2026-12-14)

Products of one leaf category (§4.21 limits: 4 desktop, 3 phone, 2 under 360px; never explained in the UI). Title "Compare products" + "Cell Phones · N products"; **"Only show differences"** switch (off by default) and, on desktop, "Clear all".

- **Desktop**: one table inside a **1px frame with a 16px radius**; the label column (200px) and one column per product, with **continuous 1px column lines** from the product header to the last row, including between the labels and the first product and through the group header rows (each group row has one cell per column so lines never break). Header cells: product card (photo, × remove, 2-line name, rating, price + old price, "Add to cart"); when there's room a dashed **"Add a cell phone · Same category"** slot that **stretches to the header's full height**. The first group, Overview, has the brand and the number of sellers; the others come from the category's attribute groups (§3.3). Adding opens the category's list with these products in the tray. While scrolling, the header stays pinned from the product names down (the photos scroll away, 5F).
- **Phone**: a full-screen flow (back arrow, no tab bar); the top bar ends with search, cart, language and the bell, as on the product page (owner, 2026-12-21). A top section with the count, "+ Add" (hidden when full) and the switch; then a **pinned product strip** (photo, × remove, name, rating, price) whose columns share the **8px grid** of the values below. Each group is a white section split by the 8px grey band (product-page structure, §12.4). Values sit in **soft grey tiles** (`#F6F6F7`, 12px radius, 12px padding, min 48px, text **vertically centered**, start-aligned); tiles in a row stretch to the same height. **No table borders on phones** (tried and rejected twice).
- **Best**: for attributes with `better` set (§3.3) and for the number of sellers (more is better), when values differ, the best value(s) get marked: desktop an inline outlined green "• Best" tag; phone a soft green tile with a thin green ring and a **20px green check badge on the tile's top corner** (pops in; a white 2px ring around it; the icon is the app's common check, **Hugeicons Tick02** (rounded stroke, the same check as the color swatches, step bar and "In your cart"), white, never a CSS-drawn tick) that never changes the tile's height; `aria-label="Best"`. Desktop's header label cell explains "Best marks the strongest value in a row."
- **Same values**: on phones a row whose values are all equal shows **one full-width tile** with the value and a small "Same on all 3" chip. With "Only show differences" on, equal rows hide and each group ends with "✓ Same on all 3: Refresh rate, Storage".
- **"Which one should you buy?"** (end of the page, desktop beside a title column, phone stacked cards after a band): one plain sentence per product ("iPhone 16 Pro is rated highest by buyers. Galaxy S25 costs the least and sells the most. Pixel 9 Pro wins the most specs."), "Based on verified buyer reviews and sales on Vendora.", and a card per product (one column each on desktop, so 2, 3 or 4 cards always fill the row; 4 go two by two under 1368px): outlined dot **badges** given to the real leader only (a tie has none), a product may hold several; on phones they top the card, on desktop they sit under the facts so that cards without one show no gap (owner, 2026-12-21): **Best overall** (highest rating, red dot) · **Best price** (lowest price, green) · **Most bought** (`stats.sales30d`, blue) · **Best specs** (most Best rows, purple); thumbnail + short name; rating + review count; "N bought this month"; "Best in N specs" (hidden at 0); two things buyers love (green ✓) and one complaint (grey −) from the review summary (§12.4 AI review summary) (hidden until there is one); the current price (no old price) + "Add to cart" on one row.
- Empty (fewer than 2): "Add at least 2 products to compare" + "Browse {category}".

### 12.13 Brands `/brands`, `/brands/[slug]` (approved design 2026-12-14)

- **Index `/brands`**: only brands we sell (§4.21, §7.3); never a world list. Title "Brands" + "Find a brand, see what it sells, and shop all its products from every store in one place." + "Search brands".
  - **Top brands** (8; phone: a snap scroller of 236px cards): name in the display font, one line of **what it sells** ("Phones, laptops and watches"), 3 grey icon tiles of its main product types, "N products · N stores" and "Shop ›".
  - **All brands**: category chips with counts (All · Electronics · Fashion…, filter the list), an **A–Z jump bar with only the letters that have brands** (sticky), letter sections of brand cards (name, an "On sale" outlined dot pill when it has deals, "Categories · N products"); phone: list rows with a chevron. Empty search: "No brands match" + "Show all brands".
  - Phone: white sections split by 8px grey bands; no header search icon (the page has its own search).
- **Brand page `/brands/[slug]`**: the product list (§12.3) scoped to the brand: the name at 56px in the display font (no logos, §18.3), the about line, Share, 4 fact tiles (Products, Stores, Rating, On sale), category chips, then the list without the Brand filter ("All {brand} products").

### 12.14 Categories `/categories` (phone approved 2026-12-14, desktop 2026-12-19)

**Phone:** the bottom tab bar's **Categories** opens this tab root (no back arrow; title "Categories"): a "Search in Vendora" field; a 92px grey **start-side rail** of top categories (icon + short name; selected = white with a red bar and red icon, sticky); the content: category name + "All N ›", a **"Flash deals"** card for that category ("Up to 50% off shoes and clothing", → `/deals`), subcategory groups (title + "See all") of 3-column **photo tiles** (grey rounded square with the category's `image`, its icon without one; owner, 2026-12-19, the board still shows icons; short label, count), and **"Top brands in {category}"** as display-font pills (→ the brand page). Subcategories that have none of their own share one group, "More in {category}" (or the category's name when it is the only group). The deals card reads "Up to N% off in {category}" from the running sales and is hidden without one. The chosen category is in the URL (`?category=`), so Back returns to it.

**From 768px up** (board `Categories`; the home page's Shop by category "See all" opens it): breadcrumb, title, then a sticky start-side list of the top categories (icon, short name, product count) beside **every category as a section on the one page**. Picking one scrolls to its section; while scrolling, the list marks the section being read. A section: name, a light-red "Up to N% off" pill (→ `/deals`, hidden without a sale), "All N products ›", the subcategory groups as on phones, with wider tiles, and "Top brands" pills (hidden without any). Tiles share the row's whole width, 5 at most; groups of one or two tiles stand side by side in pairs.

### 12.15 Not found and error pages (approved design 2026-12-14)

**Centered**, inside the normal shell (header and footer; phones keep the tab bar with no tab active). A big display-font code with a red dot ("404." / "500."; RTL digits in Yekan Bakh **Heavy**, owner 2026-12-19), an outlined dot eyebrow, a title and one line:

- **404** (`not-found.tsx`): "Page not found" · "We can't find this page" · search field ("Search products, brands and stores"; phone "Search Vendora") · "Go to home" (red) + "See flash deals" · "Popular categories" as 6 link cards (3 columns; phone a single list).
- **Error** (`error.tsx`): "Something went wrong" · "This page didn't load" · "It's on our side, not yours, and your cart and orders are safe…" · **"Try again"** (calls Next's `retry()`, which also fetches the page again, unlike `reset()`; spinner while retrying) + "Go to home" · a dashed "Reference ERR-…" box with **Copy** ("Copied"). The reference is what finds the error in a server log (Next's digest or the API's `requestId`); an error born in the browser has none, so the box and the line about it are left out.
- Unknown URLs reach the 404 through the catch-all `(store)/[...rest]/page.tsx`, so it shows in the storefront frame with a real 404 status. `app/[locale]/error.tsx` shows the same error page for what fails outside the storefront (the auth pages).

## 13. Client: data layer and i18n

### 13.1 Data

As inventory-app §13 (TanStack Query key factories per module, `lib/api-client.ts` with CSRF + refresh retry + typed errors, RHF + Zod with server error mapping, nuqs for every list/filter state). Plus:

- The API client sends `Accept-Language` from the current locale; query keys include the locale for catalog queries.
- Storefront pages (home, list, product, store) **render on the server** (RSC fetching through `API_URL`) for SEO and first paint, then hydrate TanStack Query; panels are client-rendered.
- `modules/realtime` maps Pusher events to `queryClient.invalidateQueries` keys (§8.1).

### 13.2 Routing and guards

`proxy.ts` composes next-intl's middleware with the optimistic auth redirect of inventory-app (everything under `/account/`, plus `/seller`, `/admin` and `/checkout`, needs a session cookie; `/account` itself is open and shows guests the sign-in card, §14.4). Parts that differ by sign-in state never make guests wait: the session cookie decides before the first paint, so signed-in people don't wait either: the real buttons and cards are there at once, and only the personal text fades in when the profile arrives, with no skeleton (owner, 2026-12-19). Signing out never redirects: the page stays and turns into its guest version (owner, 2026-12-19). Real checks happen on the server; the panels also gate on `me.role` / `me.storeId` (`/seller` without a store → Become a partner page; `/admin` without admin → 403 page).

### 13.3 i18n details

- **Never hard-code the site's domain** (owner rule 2026-12-15): links shown in the UI (e.g. the store link `{host}/store/{slug}`) use `NEXT_PUBLIC_APP_URL`; links the server builds (emails, §4.19) use `APP_URL`.

- `<html lang dir>` from the locale; Tailwind **logical properties** only (`ms-`, `pe-`, `start-`, `end-`); directional icons (chevrons, arrows) flip in RTL; carousels and sliders RTL-aware.
- Numbers, prices and dates via `Intl` with the locale (`fa` → Persian digits and the **Solar Hijri** calendar for dates, `ar` → Persian digits, `ckb` → Persian digits: every RTL locale shows Persian digits ۰–۹, owner 2026-12-15; this includes numbers inside translated messages: the client's `useT`/`getT` wrappers turn every digit next-intl prints into Persian in RTL; dates Gregorian for ar/ckb). Inputs accept any digit set and normalize to ASCII.
- Messages are ICU (plurals). A CI-free script `pnpm i18n:check` (client) fails when a key is missing in any locale; it runs in the client `test` script.
- Locale switcher keeps the current path and query.

## 14. Client: UX and design system

### 14.1 Direction

- **Serious, clean, modern, never crowded.** A store people trust with money. Reference: the owner's Digikala screenshots (desktop list, product page, search popover, cards with color dots, phone product page) for the _patterns_ and spacing, never a copy of the look. Not playful (no pastel washes, bubbly shapes, decorative gradients or emoji) and **not** "shadcn-looking": shadcn is only the accessible base; every primitive is restyled.
- **Fewer things per screen.** Each section has one job and a clear title; whitespace between sections, not boxes inside boxes. If a row needs a second line of small text to make sense, cut the text.
- **Color**: two brand colors, **red** (`#D61F3A`, white text on it passes AA) and **black** (`#0F1012`, the ink color and dark logo). **Primary action buttons are black** (approved 2026-12-13): every filled main button (Sign in / Continue / Verify, Checkout, Continue, Pay, Save address, result-page actions, Add to cart, the phone filter sheet's "Show results"); hover `#2A2C31`, disabled grey `#B9BBC1`, focus ring black. **Red is the accent**, used sparingly: discount pills, count badges, "Only N left", active states (step markers, checkboxes, toggles, slider), text links, the stepper icons, the auth store panel and the deals band. Everything else is neutral: **white page** (`#FFFFFF`), hairline borders (`#EBEBED`), light grey (`#F6F6F7`) only as a fill for inputs, spec tiles and disabled buttons. **Product photos have a **transparent background** (§14.8) and always sit on white**, never on a grey fill. Near-black text, grey secondary text. Green only for "positive" marks (pros, "Excellent" seller rating).
- **Shape**: cards 12px, inputs and buttons 10px, dialogs 16px, chips full pill; hairline borders, no drop shadows except one soft shadow on floating layers (menus, popovers, dialogs, sticky bars). **Icon buttons are never fully round**, except those inside the search field (owner, 2026-12-19) (approved 2026-12-13): back, bell, ⋯ and other icon buttons keep a 44px hit area and show a 36px rounded-square (10px radius) hover fill and focus ring. Joined tiles (e.g. the order tiles) hover as plain squares; only the outer corners follow the card.
- **Type**: **Bricolage Grotesque** (700, `next/font/google`, OFL) for bold titles only: page and section headings, card titles of department/category cards, the "Categories" menu label, dialog titles. **Plus Jakarta Sans** (500/600/700/800, `next/font/google`, OFL; `--font-price`) for **price numbers only**: current and old prices and the discount pill, everywhere a price is shown (cards, product page buy box, cart, checkout, panels), with tabular lining numbers; the current price is 800 weight. **Geist** for everything else (body, buttons, product titles, counts, timers). RTL uses Yekan Bakh for body text and **every number** (Persian digits; price numbers use the owner's `YekanBakh-Bold.ttf`, set as the 400 face) and **Rokh** (`next/font/local`, the owner's `client/app/fonts/Rokh-Bold.otf`, set as the 400 face) for titles; digits inside titles still render in Yekan Bakh, its **Bold** file so they are as bold as the letters (owner, 2026-12-21; a digits-only Yekan face leads the title stack via `unicode-range`). **Regular only: no font weights at all in RTL** (owner, 2026-12-15; a global `font-weight: 400 !important` under `[dir="rtl"]`, so bold, semibold and the 800 price render regular; LTR islands like the wordmark keep theirs). Hierarchy in RTL comes from size and color. Titles get their weight from the Rokh Bold file itself. Struck old prices in RTL draw their own centered line (the fonts' line-through sits off center). 14–15px body, tabular numbers for prices, counts and timers; in RTL only for timers, because Yekan's equal-width digits leave gaps around narrow ones like ۱ (owner, 2026-12-19; global in `globals.css`). The wordmark stays Geist.
- **Icons**: smooth, soft and rounded, from one set only: **Hugeicons, free "stroke rounded" style** (`@hugeicons/react` + `@hugeicons/core-free-icons`, MIT, ~4,600 icons). 24px grid, rounded caps and joins, stroke 1.75 (the owner's icon reference). Sizes: 20px in headers and buttons, 16px inline with text, 22px in the phone tab bar. Never mix in another set, hand-drawn SVGs or emoji; if an icon is missing, pick the nearest Hugeicons one. **Exception: third-party sign-in buttons use the real brand logos** (Google's 4-color "G", Telegram's blue circle), §12.9. Filled only for "on" states (saved heart, active tab, your vote).
- **Spinner** (owner, 2026-12-19): one for the whole app, `ui/spinner.tsx`: the open arc of inventory-app, turning once a second, in the text's color. In a button with an icon it crossfades with the icon, the label stays and the button dims to 70%; disabled, that icon turns grey at 40% and the label faint; in a text-only button it crossfades with the label.
- **Progress bar** (owner, 2026-12-19): NProgress, a 3px red line with a soft, still red glow at the top of the screen (from the right in RTL), for **page navigations only** (owner, 2026-12-22): a first visit while the buttons are still disabled, and every navigation to another page. Every other wait shows itself where it happens: a skeleton, a spinner in the pressed button (or beside a text button, outside it, so nothing moves), or a small spinner beside the count or title of results that stay on screen while new ones load (new filters, another sort, a search). It moves in one even glide and one soft finish, never in steps, then slides up out of view. Back, and answers within 0.1s, show nothing.
- **Language names** (the language menu) are in Yekan Bakh for Persian, Arabic and Kurdish on English pages too (owner, 2026-12-19).
- **Equal heights** (§14.6): cards and tiles in the same row are always the same height, and the same parts sit at the same line in every card.
- **Logo**: a rounded red square with a white "V" whose two strokes meet like an open shopping bag, and a small dot above it like a price-tag hole; wordmark lowercase **vendora** in Geist 700 next to it. Drawn as SVG; the square alone is the app icon and favicon.
- **Panels**: start-side sidebar with icon + label items, collapsible groups, user card at the top; content in white cards.
- **Storefront**: white header with a big search (§4.18 popover: recent searches, trending chips, one banner), a category mega menu, product rows in joined card strips (§14.5), a red full-width band behind the flash-deals row, countdown chips.
- **Cart**: item cards on the start side with image, title, seller, discount pill + old price, price, qty stepper and a trash icon; a sticky "Payment summary" card on the end side with the discount-code field, subtotal, discount (red, negative), shipping, payable total and one full-width primary button.
- **No fades** (owner, 2026-12-19; wins over any "fade" below): content never animates its opacity. Fading looks like lag, and two copies on screen are slow. New content is there at once; only sizes, positions and scale move, in about 0.2s. What still fades: the dimmed page behind menus and dialogs, the small floating layers themselves, and marks on controls (ticks, tab icons).
- **Smooth everywhere, no jumps (owner rule)**: the whole site must look good, feel smooth and be animated; user experience comes first. Nothing may jump or snap: wherever something can **change height, appear, disappear or move other elements**, it animates. Checklist for every screen:
  - **Height changes** (accordions, "show more", filter chips rows, error messages, expanding cards, category drill-down): animate the height (`grid-template-rows: 0fr ↔ 1fr` or `motion` `layout` / `AnimatePresence` with `height: auto`), ~0.2s `cubic-bezier(.2,.8,.2,1)`.
  - **Overlays** (sheets, dialogs, menus, popovers, the search panel, toasts): animate **in and out**; keep them mounted until the exit finishes (never unmount on close). Sheets slide (0.36–0.42s, `cubic-bezier(.32,.72,0,1)`), backdrops fade.
  - **State changes on controls** (checkboxes, radios, switches, chips, hearts, tabs, sort pills): color/scale transitions, never instant swaps; icons that toggle get a small pop.
  - **Content swaps** (filter results, page of products, loading → data): the new content replaces the old at once (`Swap`) while the box glides from the old size to the new one; every skeleton → data change goes through it (owner, 2026-12-19); skeletons match the final size so nothing shifts.
  - **Every number animates** (owner rule 2026-12-15): prices, totals, balances, KPIs and stat tiles, chart values, ratings, counts, badges, timers, quantities, result counts, everywhere (storefront and all three panels).
    - **Appears** → counts up from 0 to its value (~0.8s, ease-out), once, when its page opens, in view or not (owner, 2026-12-19). Never again on scroll or Back; numbers that appear later (more products, another sort, a menu) show their value at once.
    - **Changes** → counts or rolls from the old value to the new one (cart total after a qty change, a price after a variant pick, a badge after a new item, a balance after a top-up); timers tick with a digit roll; count pills pop in.
    - One shared `AnimatedNumber` component (`motion` `animate`/`useSpring`) does all of it and formats through `Intl` for the locale (Persian digits in every RTL locale, §13.3), so the animated digits match the final text. Width uses `tabular-nums` so nothing shifts while it counts (LTR only, see Type).
    - `prefers-reduced-motion` → shows the final value at once.
  - **Reserve space** for things that load late (images with fixed aspect ratio, badges with fixed height) so nothing moves when they arrive.
  - **No press effects** (owner, 2026-12-15): buttons, inputs, search boxes, chips and rows show nothing of their own while pressed (no `:active` scale, fill or shadow). The one exception: every button, and every link that looks or works like one (Sign in, icon links, menu rows, tabs; owner, 2026-12-19; not the page links in the desktop header's nav row), shows a **ripple** from the press point (a circle in the button's text color at 16%, growing in 0.55s to reach the far corner; it holds while the pointer is down and fades once released; clipped to the button, or to the 36px square on icon buttons; none when disabled or under reduced motion). Hovers transition (0.2s); feedback comes from the result (a toggled state, a pop after a save, a toast).
  - Lists animate enter/exit/reorder (as inventory-app §14).
  - **Filters always animate** (owner rule 2026-12-14): applying or clearing any filter, tab, search or sort (storefront and all three panels) keeps the old results until the new ones are there (the progress bar says they are coming), then replaces them at once; the container glides to its new height and counts roll (owner, 2026-12-19). Pointing at a category in the filters already loads it. Same for pagination (§14.6).
  - **Every element that enters, exits or moves animates** (owner rule, repeated 2026-12-14): rows added/removed/selected, toasts, bulk-action bars, badges that change, steppers' numbers, dropdowns, tooltips. If something can appear with a jump, it is a bug.
  - Short and calm, never bouncy for its own sake; `prefers-reduced-motion` turns movement off and keeps color changes.
- Accessibility: WCAG AA contrast, visible focus rings, keyboard navigable menus/search/variant pickers/dialogs, ARIA on custom controls, 44px touch targets.

### 14.2 Tokens

CSS variables for colors, radius, shadows and font families per direction (`--font-sans` = Geist and `--font-display` = Bricolage Grotesque and `--font-price` = Plus Jakarta Sans in LTR; `--font-sans` Yekan Bakh, `--font-display` Rokh and `--font-price` Yekan Bakh Bold in RTL). Defined once in `globals.css`; components use tokens only.

### 14.3 Light theme only

There is no dark mode and no theme toggle (D24, the owner's decision). Product photos are transparent (§14.8), but they are always shown on white surfaces; nothing is designed or tested for a dark background. Set `color-scheme: light` and `<meta name="theme-color" content="#FFFFFF">`.

### 14.4 Mobile: app-like

On phones (< 768px) the client must **feel like a native app**, not a shrunk website:

- **Bottom tab bar** (storefront and account): Home, Categories, Cart (badge, always the center tab), Products (`/products`, all products), Account (the wishlist lives in Account → Wishlist, and the heart on cards still saves to it); a **floating glass bar** aligned to the page grid: **16px** from the side and bottom edges (bottom = `16px + env(safe-area-inset-bottom)`), 68px tall, 24px radius, white at 88% with `backdrop-filter: blur(20px) saturate(180%)`, a faint 6% hairline and a soft shadow (no hard top border). Each tab is a full-height tap target: a 56×32 icon slot (22px Hugeicons) 4px above an 11px label. Inactive: grey icon, light-grey label. **Active**: soft-red pill (`#FDECEE`) behind the icon, the icon in **fill mode** (solid red shape; inner details such as the cart's bars, the bag's tag line and the home's door cut out in white), since Hugeicons free has no solid set, the filled versions are drawn by filling each icon's outer shapes and adding the white detail strokes, red label (same weight as inactive, only the color changes); the pill grows in sideways (0.35s) on tab change; the icon slot shrinks to 90% while pressed. Cart badge: red count pill with a white ring on the icon's top end corner, optically centered (§14.5). **Always visible**: it stays in place while scrolling (never hides). Page content keeps 108px bottom padding so the last item clears the bar; full-screen flows and sheets cover it; visible focus ring inside each tab. No transitions with reduced motion. Panels (seller/admin) use a top bar + a drawer menu instead.
- **Top app bar** per screen: back arrow (flips in RTL) + title + 1–2 icon actions; the arrow goes **to the page the visitor came from** (owner, 2026-12-20), and to the page above when they opened this one directly or came from signing in; on the home screen: logo on the start side; on the end side three **tightly grouped** icon buttons (36px wide × 44px tall, no gap, the last flush with the screen padding), in order **location** (Hugeicons Location01, opens the delivery-address bottom sheet; signed out it opens "Choose address") · **language** (Hugeicons Globe02, icon only, opens the language bottom sheet: English, فارسی, العربية, کوردی with a check on the current one) · **bell**; search field below them. Tapping the search field plays the **same morph as desktop (§12.1)**, adapted to the phone: the field expands with a clip-path reveal (0.38s, `cubic-bezier(.2,.8,.2,1)`) from its own rounded rectangle into a full-screen search page (back arrow + autofocused input with a clear ×, then recent and trending searches fading in 0.1s later); back, Escape or the system back gesture play it in reverse (0.22s); none with reduced motion.
- **Full-screen flows** for focused tasks: sign-in, sign-in code (big 6-digit boxes, resend timer), address picker, filters, checkout steps, variant picker. Each has its title at the top and **one full-width primary button pinned to the bottom** above the safe area.
- **Bottom sheets** instead of dialogs and dropdowns: sort, "save to list", seller list, share, language, confirmations, and the question/review dialogs (§14.7) as tall sheets.
- **Sticky bottom action bar** on the product page (price + "Add to cart") and the cart (total + "Checkout").
- Horizontal scroll rows (snap) for categories, deals and product rows; 2-column product grid on lists, always **inset 16px from the screen edges in a 12px-radius frame** with hairline dividers (never edge to edge), so the card hover has room; filters open as a full-screen sheet with a sticky "Show N results" button.
- **Settings-style lists** (account home, profile and similar menus): iPhone Settings look, as §12.6 "Account home".
- Inputs at least 16px (no iOS zoom; the home search field's placeholder is 14px, owner 2026-12-19), 44px touch targets, no hover-only UI, press feedback on tappable items, skeletons shaped like the screen, swipe-down to close sheets.
- **Phone spacing system** (keep it exact; mobile polish matters as much as desktop): 16px side padding everywhere; **28px between home sections** (brands and categories too); 12px from a section title row to its content; section titles 18px/700 display font with "See all ›" 13px/600 on the end side; cards and panels 16px inner padding and 16px radius; 12px gaps between cards in a row and between the two hero side cards (brand names 40px apart, category tiles 28px apart); horizontal scrollers keep a **16px space from both screen edges at both scroll ends** (done with `::before`/`::after` spacers of `16px - gap`, because end padding on scroll containers is unreliable) and snap at that edge (`scroll-padding-inline: 16px`), hide the scrollbar, and size items so the next one **peeks in** (a cue to swipe); the last section ends 24px above the tab bar; search field and icon buttons 44px tall.
- **Phone type scale** (whole pixels only, never 12.5/13.5-style half sizes): 10px only for count badges (tab bar, filter counts); 11px for tab labels, checkout step labels and tiny pills (discount %, Official, Default); **12px is the smallest caption** (old price, "each", "Balance", "You save"); 13px secondary/meta lines and notes; 14px body and list text (rows of sheets, menus, settings lists and the footer too; owner, 2026-12-19); 15px titles in lists, cards and bottom sheets; 14px inputs, value and placeholder (owner, 2026-12-23); 16px primary buttons; 17–18px section titles; 20px screen titles in the top bar; 24px+ only for hero headings and big prices. Shorten long phone copy (option descriptions, notes) to one line rather than shrinking it.
- **Comparing values on phones** (lesson from compare, 2026-12-14): use soft grey tiles on a shared 8px grid, never table borders or column rules; markers such as "Best" sit on the tile's corner and never change its height; text in tiles is vertically centered.
- PWA basics: web manifest, theme color, app icons from the logo, standalone display mode.
- Desktop keeps the full layout (header + mega menu, sidebars, multi-column grids); tablets use the desktop layout with fewer columns.

### 14.5 Product card

One `ProductCard` everywhere a product appears in a grid or row. **Every card shows the same parts in the same places, whatever the product** (no size chips for clothes, no per-category extras):

1. **Image**: square, the transparent photo (§14.8) `object-contain` on **white** (no grey fill, no frame), small inner padding.
   - Top start corner: up to 4 small **color dots** stacked vertically (+ a tiny `+` when more), only colors with an in-stock offer; nothing when the product has no color axis.
   - Top end corner: a plain **heart icon** (outline, 20px, no circle or background), filled red when saved. One tap toggles; signed out → sign-in.
2. **Title**: 2 lines max, 14px/500, always taking 2 lines of height so the rows below line up.
3. **Meta line** (always shown, same height on every card): on the start side the **score**, `★ 4.6 (3.4k)` = average rating (one decimal) + review count in grey (`★ New` when there are no reviews yet); on the end side the **brand badge**, a small grey pill (`#F6F6F7`, 11px, the brand name, links to `/brands/[slug]`).
4. **Bottom block**, pinned to the bottom: **one price group on the left** (start side; mirrors to the right in RTL), left-aligned and tight (no gap between its two lines): line 1 = red discount pill (`25%`, the number and `%` only, **never a minus sign**) **right next to** the struck-through old price, 5px apart (the line keeps its height when there's no discount); line 2 = the price, 18px/800 in `--font-price`; on the other side the **quantity, always**: grey "N in stock" (the buy-box offer's stock, §4.3), red "Only N left" when stock ≤ 3. Out-of-stock cards show grey "Out of stock" and no price group. Flash deals add a thin "N% sold" progress bar below, shown at 0% too (owner, 2026-12-19).

- **Compact size** (card narrower than ~200px, i.e. phone rows and 2-column grids; a CSS container query on the card, not a separate component): 12px padding and 8px gaps, title 12.5px/18px (2 lines), meta 11px with an 11px star, brand badge 10px/16px tall, discount pill 10px/16px tall, old price 11px, price 15px/800, stock 10.5px, heart 18px, color dots 6px. Same parts, just tighter, so phones show more and stay clean.
- **Breadcrumbs** (list, product and every nested page): an `<ol>` in `<nav aria-label="Breadcrumb">`. The first item is a **Home icon only** (Hugeicons Home01, 17px; 18px on phones) with `aria-label="Home"`; items are separated by **ArrowRight01 chevron icons** (14px, light grey `#B4B7BD`, mirrored in RTL), never `/` or `›` text. Links are 13px grey (12px on phones), 28px tall (32px on phones) with 6px side padding and an 8px radius; hover fills `#F6F6F7` and darkens the text (no underline). The last item is the current page: ink, 500 weight, `aria-current="page"`, not a link. The row is pulled back 6px so the home icon lines up with the content edge. Labels use the full category name (`Category.name`). On phones it's one line that scrolls sideways, with the icon at the 16px edge.
- **Badges and pills are optically centered**: every pill, badge, chip and timer box (discount pill, brand badge, "N products" chip, timer, counts) is `inline-flex` + centered with a fixed height, `line-height: 1` and `text-box: trim-both cap alphabetic`, so the number sits exactly in the middle (no padding-based vertical centering).
- The list API returns `colors: { options: [{ label, hex }], more }` per product (empty when the product has no color axis).
- In rows (home, similar products) cards sit **joined in one strip**: a shared white container with hairline dividers between cards; in list grids they are separate cells divided by hairlines (like a table of cards). Cards **share one hairline** with their neighbors (grid `gap: 1px` over a `#EBEBED` background, plus `padding: 1px` for the outer frame), never a border per card. **Hover (desktop), the only hover effect**: the hovered card's full frame, all 4 sides, turns primary red (`#D61F3A`), drawn as a 1px `::after` at `inset: -1px` so it **covers the shared hairlines** instead of doubling them (neighbors are unaffected; the hovered card gets `z-index: 1`; outer-corner cards round the red frame to the strip's radius); hover only on devices that really hover (`@media (hover: hover)`), and for keyboard focus `:has(:focus-visible)`, never `:focus-within`, so clicking the heart (or tapping a card on a phone) does not leave the card lit. With the red frame comes a **soft red glow shadow** that sets the hovered card apart (6 layered, very low-opacity red shadows with **no offset**, so the glow surrounds all 4 sides and corners evenly with a very smooth falloff: `0 0 1px rgba(214,31,58,.08), 0 0 6px …,.06), 0 0 14px …,.06), 0 0 28px …,.07), 0 0 48px …,.07), 0 0 80px …,.06)`; fades in over 450ms with `cubic-bezier(.22,1,.36,1)`); strips therefore don't use `overflow: hidden` (corner cards round themselves) so the glow isn't clipped. No image scale, no lift; the border fades in 200ms; no transitions with reduced motion.

### 14.6 Layout rules

- **Short labels**: tiles, slider rows, menus and chips use short one- or two-word labels ("Beauty", not "Beauty & Personal Care"; "Phones", not "Cell Phones & Accessories"): `Category.shortName`, falling back to `name`. Full names stay for page titles and breadcrumbs.
- **Equal heights**: grids use `align-items: stretch`; every card/tile is a flex column whose last part is pushed to the bottom (`mt-auto`), or with `justify-content: space-between` for short info cards (wallet, shipping): exactly two groups, the title row at the top and everything else (amounts, progress bar, action) grouped together at the bottom, so a stretched card never shows an empty band and its middle never spreads apart; text parts have fixed line clamps and reserved heights. Category cards in one row have the same number of tiles; side cards beside a hero match the hero's height.
- One page = a few clear sections, each with a 20px/600 title and an optional "See all ›" link on the end side. 40–48px between sections on desktop, 24px on phones.
- At most 5 cards per row on desktop (4 on list pages with a sidebar), 2 on phones.
- **Every disabled option explains itself with a tooltip** (shadcn `Tooltip`, used generously): out-of-stock variants ("Out of stock in Desert"), the stepper's `+` at the limit ("Only 2 left in stock"), zero-result filter options ("No products match your other filters"), locked actions, unavailable delivery slots, and so on. Style: ink `#0F1012` bubble, white 12px/500 text, 6px radius, 6×10px padding, small arrow, max 220px wide, appears after ~120ms with a fade and a 4px slide (`TooltipProvider delayDuration={120}`), rendered in a portal so no container clips it. Use `aria-disabled="true"` (plus a guarded handler) instead of the native `disabled` attribute on buttons, so the control still receives hover and keyboard focus and the tooltip shows on focus too; the reason is also in the accessible name or `aria-describedby`. Native checkboxes keep `disabled` and the tooltip goes on their row. On touch, a tap on a disabled option shows the tooltip for ~2s.
- **Loading is always a skeleton**, never "Loading…" text or a lone spinner: lists, cards, sections and "show more" pages render grey shimmering blocks shaped like the content (`#F0F1F3` → `#F8F8F9` sweep, 1.4s; 6px radius; static under reduced motion), sized so the real content replaces them without a jump, plus a visually hidden `role="status"` message. Skeletons are **detailed**: they repeat the item's real anatomy piece by piece at real sizes, e.g. a review skeleton has 5 star squares, a title bar, the recommendation icon + line, 3 body lines of uneven length, pros/cons bullets, and a footer with name, a pill for the badge, date and two vote pills; a question skeleton has the icon circle, title lines, the vote pills and a tree with an answer node (name, badge pill, date, 2 lines) and the answer-button block on the rail. Never generic grey bars, except in menus and bars, where a skeleton is a plain rounded box the size of the button it stands for (owner, 2026-12-19). **Never skeleton → empty state** (owner, 2026-12-19): a skeleton shows only when there is something to show; popovers, menus, sheets and tabs load their data with their trigger, so they open straight into the list or the empty state. **The signed-in person's own profile has no skeleton** (owner, 2026-12-19): the header's bell and account button, the phone bell and the Account page's profile card are there from the first paint at their final size (the session cookie decides), and only the personal text (initials, name, email) fades in when the profile arrives. Nothing moves.
- **Text links never underline**, anywhere. An inline link (`.lk`) is red `#C21B34`, 500 weight, followed by a 14px chevron icon (ArrowRight01; ArrowDown01 for in-page jumps), mirrored in RTL. Hover darkens the color to `#9C1428` and slides the icon 3px forward (2px down for jumps) over .3s; focus shows a 2px red ring. Pill and card links use a fill change instead.
- **Buttons** (one `Button` component, sizes 36/44px; a link rendered as a button or pill never underlines on hover, its hover is a fill change):
  - **primary**: red fill, white text; disabled = grey fill (`#F6F6F7`) with grey text, not a faded red;
  - **secondary**: white with a hairline border, near-black text;
  - **ghost / link**: text only, used for "See all ›" and inline actions;
  - **chip button**: pill with a hairline border, label + chevron `›` (e.g. `21 reviews ›`, `9 questions ›`), used to jump to a section or open a sheet;
  - **option button**: outline, used for variant and choice pickers; selected = 2px near-black border + a check mark; out of stock = struck-through label, not clickable;
  - **icon button**: a bare icon with a 40px hit area, no background (header icons, card heart, action rail).
- **Selects** (approved 2026-12-14): every select is shadcn/ui, never a native `<select>` or a hand-made dropdown. One value → `Select`; searchable or many values (country, category, multi-select scopes) → `Popover` + `Command`. Their content renders in a **Radix portal**, so a dialog, a card with `overflow:hidden` or a sticky bar never clips it, and it flips up when there is no room below. On phones a select with more than ~6 options opens a `Drawer` (bottom sheet) instead.
- **Page actions in panels** (approved 2026-12-14, all panels and any page with this kind of action): on desktop, a page's main action (Save changes, Publish…) sits **at the top**, in the title row across from the title, beside the page's other actions. **No floating or sticky save bars** at the bottom of a desktop page.
- **Phone action bars**: the primary actions of a full-screen phone flow (wizard Back/Next, form Save, cart/checkout pay) sit in a bar **fixed to the bottom of the screen** (white, hairline on top, safe-area padding) and the bottom tab bar is hidden on that screen; the page gets bottom padding so nothing hides under the bar. The bar never floats mid-page.
- **Image uploads** (one `ImageUpload` component everywhere: store logo, seller-request logo, profile photo, product photos): an empty field is a dashed **drop zone** ("Drop an image here or choose a file", "JPEG, PNG or WebP, up to 5 MB"; the whole zone is the file picker and accepts drag and drop). Once a file is picked it becomes a **file row**: 56px thumbnail (round for the profile photo), file name, "{size} · uploads when you save" ("· uploaded" once saved), and **Replace** / **Remove** buttons (icon-only on phones). Type and size are checked on pick (and again by the server): "Use a JPEG, PNG or WebP image." / "{name} is 6.2 MB. The limit is 5 MB." under the zone. Product photos use the same zone with `multiple` ("Drop photos here or choose files", "PNG or WebP with a transparent background, at least 800 × 800 px, up to 5 MB each", up to 10; other types: "Product photos need a transparent background (PNG or WebP)."), then a grid of only the real photos on a checkerboard (§14.8; cover badge on the first, "Make cover", remove ×, file name under each); no placeholder tiles.
- **Segmented tabs on phones** share the full width equally, whatever the number of options; never a track with empty space after the last option.
- **Status badges** (approved 2026-12-14, every page): an **outlined dot pill**: white fill, 1px `#E4E5E8` border, full radius, `#3A3D44` 600 text (12px; 11px/20px tall for small inline badges like Buyer, Official), and a 7px colored dot before the label. Only the dot carries the meaning: **green** `#16A34A` good/done (Active, In stock, Delivered, Approved, Buyer, Official, Free shipping), **blue** `#2563EB` in progress (Paid, Checking, Sending, In progress; the dot pulses softly on the live step), **amber** `#F59E0B` waiting or timed (Low stock, Pending, In review, countdowns), **red** `#DC2626` problem (Out of stock, Failed, Rejected, Suspended), **grey** `#9CA3AF` off (Paused, Cancelled, Hidden). Never filled colored pills. Not badges, so unchanged: count bubbles (tabs, nav, cart), the red discount pill, labels on product images, and notices with an icon.
- **Panel layout** (user, seller, admin): the panel container is exactly as wide as the header's content (1320px inner, starts under the logo and ends under the cart icon); the sidebar stays 272px and all the extra width goes to the content.
- **Panel tables and lists** (all three panels):
  - **Row actions**: at most one visible control per row besides shortcuts like the stock stepper: a ⋯ menu holding **Edit** first, then the others, Delete last in red. Never a separate pencil next to the ⋯. The open menu sits above the rows below it.
  - **Selection**: a checkbox column; a selected row gets a light grey fill (`#F7F8FA`), never red or black; the bulk bar is light grey (`#F6F7F8`) with white outline buttons ("N selected", actions, Clear), Delete neutral until its confirm dialog. Same on phones (row tint + the same bar).
  - **Pagination** (approved 2026-12-14): every panel table **and every list that can grow** is paginated, **20 rows per page**: under the table "Showing 21–40 of 134" on the start side and Previous / page numbers (1, the current page ±1 and the last, with … gaps) / Next on the end side; the current page has a soft grey fill (`#F0F1F3`, bold), Previous/Next are outline buttons and grey out at the ends. **On phones there is no pagination bar** (approved 2026-12-15): the next 20 rows load when the user scrolls near the end (an `IntersectionObserver` sentinel, `useInfiniteQuery`), with a centered "Loading more…" row (small spinner) and skeleton rows; desktop keeps the bar, which sits inside the list's panel under a hairline, after the rows (cards lists too). The page lives in the URL (`?page=`, nuqs), resets to 1 when a tab, filter or search changes, and keeps the list height while the next page loads (skeleton rows), then crossfades (§14.1). **Hidden when there is only one page.** The API side is `?page&limit=20` with `meta.total` (§7.1).
    - Paginated: user: orders, wallet transactions, reviews and questions, notifications. Seller: offers, shipments, ledger, withdrawals, discount codes, submissions, edit suggestions. Admin: orders, shipments, products, edit suggestions, Vendora offers, decided requests, users (and a user's orders), stores, brands, discount codes, moderation, withdrawals, ledger, audit log.
    - Not paginated (always short or capped): addresses, saved lists, recent visits (20 max), home banners, the category tree, waiting request cards, dashboard widgets (top stores, low stock, latest shipments).
- **Filter rows**: controls that share a row have one height (segmented control 38px = `sm` dropdown 38px = search; 40px on phones).
- **Pills never wrap alone**: status pills (Paused, Free shipping, No longer available) stay on the line of the text they belong to and shrink with it; when space is short the text truncates, the pill keeps its line.
- **Empty states** (approved 2026-12-14): every list, table and panel has one. Anatomy: an 88px rounded icon tile (white-to-grey gradient, hairline ring, soft shadow) with a dashed halo and a small red dot; a display title (18px/700) saying what is missing ("No withdrawals yet"); one line of help (14px, muted, max 360px) saying how it fills up; and **one** next-step button when the user can act ("Sell a product", "Add an address", "Start shopping"). Inside cards and tables use the small variant (64px tile, 16px title). Two cases are worded differently: **nothing yet** (invite the first action) and **nothing matches** (offer "Show all" / clear the filter). A new seller's dashboard opens with a **"Get your store ready"** 3-step checklist (first product, store page, first code); KPIs read "No sales yet" / "No ratings yet" instead of fake zeros or −100%, and the sales chart shows "No sales yet" over an empty grid. Empty lists show a heart cover with "Tap the heart on a product to save it". Sell a product opens on an idle search state ("Find the product you want to sell" with a few "Try" chips), and "Not in the catalog yet" offers "Create a product" (the separate create card hides then, so the action is never shown twice). The product list's "No products match these filters" uses the same anatomy with "Clear all filters".

### 14.7 Dialogs and forms (feedback and questions)

**Every dialog in the app is a `ResponsiveDialog`** (rule, approved 2026-12-13): a centered dialog on desktop (480px wide, 16px radius, soft shadow, dimmed backdrop) and a **drawer** (bottom sheet with a grab handle) on phones, from one component. Never use a desktop-only dialog or a phone-only sheet for a form or confirmation; only large flows (seller form, address with map) become full-screen sheets on phones. Same anatomy everywhere:

- **Header**: title (16px/600, 15px on phones) on the start side, close `×` icon button on the end side, a hairline under it.
- **Body**: scrolls; labels above fields; required fields marked `*`; grey-filled inputs and textareas (`#F6F6F7`, no border until focus); a `0 / 500` counter under long text fields; errors in red under the field.
- **Footer**: hairline above; one full-width **primary** button, disabled (grey) until the form is valid; a small muted note under it ("By posting you agree to the Vendora community rules", with the link).

**Ask a question** (and **Answer**, same layout): title "Ask a question"; the line "Ask anything about this product"; one textarea with a counter; "Post question".

**Write a review**:

1. **Rating\***: a 5-step slider with the labels Very bad, Bad, OK, Good, Excellent under it; the chosen label shows next to the field name ("Rating: Good").
2. **Would you recommend it?** Three option buttons with icons: Recommend (thumbs up), Not sure, Don't recommend (thumbs down).
3. **Title\***: one-line input.
4. **Pros** and **Cons**: an input with an add `+` button inside it; added items show as a list below with a green `+` / red `−` and a remove `×`; up to 5 each.
5. **Your review\***: textarea with a counter.
6. **Post review**. No photo or video upload.

**From a store page** (approved 2026-12-14): "Write a review" first shows **"Pick a delivered product from {store}"**: radio cards of your delivered items from that store (thumbnail, name, variant, "Delivered Dec 2"; already reviewed ones greyed with "Reviewed"), then "Continue" opens the form above with that product (a "Change" link goes back). The store rating is built from these reviews (§4.15); there is no separate store review. With no delivered items the dialog shows the empty state below.

On phones each dialog is a bottom sheet (grab handle, up to 92% tall, footer pinned); the recommend buttons stack icon over label.

Editing your review opens the same dialog filled in (approved 2026-12-14): title **"Edit your review"**, the primary button reads **"Save changes"** and stays disabled until something changes. Deleting is not in the dialog (owner, 2026-12-22): it is the last item of the post's ⋯ menu (the account panel's Delete button), and asks "Delete your review?" · "Your rating and review are removed from this product and its average. You can write a new one later." Questions and answers edit the same way ("Edit your question" / "Edit your answer", the text as written).

**Delete confirms** (owner, 2026-12-22): the main action is filled red (`Button` variant `destructive`) beside a secondary "Keep".

**Confirm dialogs** ("Delete your review?" and every other delete): on desktop the two buttons are small (40px) and sit side by side at the end of the footer, the red one last; on phones they stay full width, one under the other (owner, 2026-12-20).

**After posting** the dialog closes and a dark toast slides up for ~3 s: "Your review is posted. Thanks for sharing!" / "Your review is updated." / "Your review is deleted." / "Your question is posted. We'll notify you when someone answers." / "Your answer is posted.". The product page's review button then reads "Edit your review".

**Store review with nothing to review**: "Nothing to review yet" · "You can review {store} after one of your orders from it is delivered." · "Browse {store}'s products" (closes the dialog and opens the Products tab).

**Under each review, question and answer**: thumb-up and thumb-down icon buttons with counts (§3.16), your vote filled; "Answer" ghost button on questions; the answer count as a chip button that expands the thread.

### 14.8 Product images

- Every **product and variant photo has a transparent background** (cut-out product, no white or colored box behind it). Banners, store logos and avatars may be opaque.
- Accepted uploads: PNG or WebP **with an alpha channel**, at least 800×800, at most 5 MB. The server re-encodes to WebP **keeping the alpha channel** (sharp, quality 82, max 1600px, metadata stripped) and stores one file per photo in Vercel Blob.
- The server rejects a `kind=product` upload whose image has no alpha channel or whose four corners aren't transparent (`422 IMAGE_NOT_TRANSPARENT`, message: "Product photos need a transparent background (PNG or WebP)").
- The uploader shows the photo on a checkerboard so the seller can see the transparency, then the preview on white as it will appear.
- The photos are always displayed on white (light theme only, D24). Demo seed product images are transparent too.

---

### 14.9 Toasts (approved 2026-12-15)

Boards `Toasts` (every scenario, playable, with the rules), `MobileToasts`, `MobileToastsBar`, `MobileToastsUndo`.

- **Built on shadcn `sonner`** (`components/ui/sonner.tsx`), restyled completely: one `<Toaster>` in the root layout; looks come from `toastOptions.unstyled` + `classNames`, and **all behavior is Sonner's own** (stacking, hover pause, swipe to dismiss on touch, keyboard, live region). Never a hand-made toast.
- **Toaster**: `position="bottom-center"`, `visibleToasts={3}`, `gap={10}`, `offset={24}`, `mobileOffset` from a `--toast-offset` CSS variable the layout sets (12px above the tab bar, 96px; above a sticky action bar, 92px; plus the safe area), `closeButton` (hidden on phones), `icons` = Hugeicons, `dir` from the locale.
- **Calls**: `toast.success` · `toast.error` · `toast.warning` · `toast.info`; slow work uses `toast.loading()` then `toast.success(msg, { id })` to replace it in place (or `toast.promise`); at most one `action: { label, onClick }`.
- **Look**: dark `#0F1012`, 14px radius, soft shadow; desktop 400px wide; phones full width minus 16px. 16px padding (10px before the ×); the icon, text, action and × share **one vertical center**, 12px gaps. Title 14/20 semibold, optional grey line 13/18. Action = small white button (32px). × = 28px ghost button.
- **Icons**: plain 20px outline Hugeicons, tinted: CheckmarkCircle02 green (done), AlertCircle red (error), Alert02 amber (warning), InformationCircle grey (info), the shared spinner (loading, §14.1). No filled badges.
- **Durations**: 4 s; with an action 6 s; Undo 5 s with a 2px line draining along the bottom (CSS on top of Sonner, paused while the stack is spread); errors 8 s; loading until it resolves.
- **Stack**: Sonner's: newest in front, the ones behind peek 10px, shrink 5% each, take the front toast's height and hide their content (lighter greys); hover (desktop) or tap (phone) spreads them; timers pause while spread.
- **Scenarios**: Added to cart (+ View cart) · Changes saved · Undo (remove from cart, delete an address, move to Saved for later) · Sent for review (§4.15.1) · Error (+ Retry) · Warning (cart changed) · Realtime notification (order shipped… + View → Account → Notifications, §4.19) · Loading → done (pay, upload, translate) · Copied.
- Errors use `role="alert"`; Alt+T focuses the toaster. Copy follows §4.20 (Persian friendly tone).

## 15. Environment variables

Each app documents every variable in its `.env.example`. Secrets live in `server/.env` and `client/.env.local` (git-ignored; since 2026-12-22 Claude may read and edit them locally, replacing inventory-app D45's block, but never prints or commits their values).

### 15.1 Server (`server/.env`)

| Variable                                                                                            | Notes                                                                                                                                             |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`, `PORT`, `APP_URL`, `SERVER_URL`                                                         | `SERVER_URL` = public server origin (webhooks, QStash callbacks)                                                                                  |
| `MONGODB_URI`                                                                                       |                                                                                                                                                   |
| `TRUST_PROXY`, `LOG_LEVEL`, `UPLOAD_DIR`                                                            | proxy hop count (default 1), pino level (default `info`), local storage folder (default `./uploads`); as inventory-app                            |
| `JWT_SECRET`, `CSRF_SECRET`, `OAUTH_COOKIE_SECRET`, `CODE_HMAC_SECRET`, `COOKIE_SECURE`             | as inventory-app                                                                                                                                  |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`                                                          |                                                                                                                                                   |
| `TELEGRAM_BOT_TOKEN`                                                                                |                                                                                                                                                   |
| `MAIL_DRIVER`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`                                                | Gmail app password; production refuses `console`                                                                                                  |
| `STORAGE_DRIVER`, `BLOB_READ_WRITE_TOKEN`                                                           |                                                                                                                                                   |
| `PAYMENT_DRIVER`, `MOCKGATEWAY_SLUG`, `MOCKGATEWAY_API_KEY`, `MOCKGATEWAY_WEBHOOK_SECRET`           | gateway made from the Stripe template: its slug, its `sk_test_…` key and our own password it sends back in each webhook's `X-API-Key` header (§6) |
| `REALTIME_DRIVER`, `PUSHER_APP_ID`, `PUSHER_KEY`, `PUSHER_SECRET`, `PUSHER_CLUSTER`                 |                                                                                                                                                   |
| `JOB_DRIVER`, `QSTASH_URL`, `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY` | `QSTASH_URL` = the region's URL; token and keys belong to that region                                                                             |
| `GEMINI_API_KEY`, `GEMINI_MODEL`                                                                    | `GEMINI_MODEL=gemini-helium` (free tier, fast enough for a button)                                                                                |
| `GROQ_API_KEY`, `GROQ_MODEL`                                                                        | optional fallback for translations and summaries; `GROQ_MODEL=openai/gpt-oss-120b` (free tier)                                                    |
| `NOMINATIM_USER_AGENT`                                                                              | optional; without it `Vendora/1.0 (+<APP_URL>)`                                                                                                   |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`                                                           |                                                                                                                                                   |

### 15.2 Client (`client/.env.local`)

`API_URL` (server-side rewrite target), `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_PUSHER_KEY`, `NEXT_PUBLIC_PUSHER_CLUSTER`, `NEXT_PUBLIC_TELEGRAM_BOT_ID`, `NEXT_PUBLIC_TELEGRAM_BOT_USERNAME`.

### 15.3 Accounts and credentials the owner provides

All keys for local development are collected once in **task 0H**, with a click-by-click guide per service (`bash scripts/doc.sh task 0H`). "When" is the phase that first uses them.

| Service        | When                    | What                                                                                                  |
| -------------- | ----------------------- | ----------------------------------------------------------------------------------------------------- |
| Gmail SMTP     | Phase 1 (auth)          | Gmail address + app password                                                                          |
| Google OAuth   | Phase 1                 | OAuth client (local redirect URI), later the prod URI                                                 |
| Telegram       | Phase 1                 | bot from @BotFather; its Login Widget allowed URL is the production one only (localhost is refused)   |
| Pusher         | Phase 2 (realtime base) | one Channels app on the Sandbox plan, for local and production                                        |
| Upstash QStash | Phase with auto-process | free account (or Vercel Marketplace integration in prod)                                              |
| MockGateway    | Phase 07 (money core)   | free account, gateway from the Stripe template (slug, key, webhook secret, redirect URL, CLI webhook) |
| Gemini         | Translation step        | Google AI Studio API key                                                                              |
| Groq           | AI fallback             | console.groq.com → API Keys → Create API Key (free, no card)                                          |
| Vercel         | Deploy phase            | CLI login or scoped token                                                                             |

## 16. Environments and deployment

### 16.1 Local

`pnpm dev` starts local MongoDB (replica set), the server and the client (as inventory-app). Local drivers: `MAIL_DRIVER=console`, `STORAGE_DRIVER=local`, `JOB_DRIVER=local`, `PAYMENT_DRIVER=mockgateway` (webhooks reach localhost through the MockGateway CLI `listen --forward-to`), `REALTIME_DRIVER=pusher` (dev app), translations by Gemini (`GEMINI_API_KEY`).

### 16.2 Production ($0)

| Piece    | Where                                                                                        |
| -------- | -------------------------------------------------------------------------------------------- |
| server   | Vercel project `vendora-server` (root `server/`, Express support, as inventory-app)          |
| client   | Vercel project `vendora-client` (root `client/`)                                             |
| database | MongoDB Atlas **M0** added from Vercel dashboard → Storage (Marketplace) on `vendora-server` |
| images   | **Vercel Blob** added from Storage on `vendora-server`                                       |
| realtime | Pusher Sandbox (same app as local)                                                           |
| jobs     | Upstash QStash free (Vercel Marketplace integration or direct)                               |
| payments | MockGateway free, webhook → `https://<server>/api/v1/webhooks/mockgateway`                   |

No Vercel cron needed (QStash + TTL indexes + the admin sweep).

### 16.3 Deployment phase (last phase, 4 tasks)

- **Task A — server**: create the Vercel project from `server/`, set env vars, add MongoDB Atlas and Vercel Blob from the Storage page, deploy, check `/api/v1/health`, with each key from 0H as an env var.
- **Task B — client**: create the Vercel project from `client/`, set env vars (`API_URL` = server URL), deploy. Enable the **Vercel GitHub integration** for both projects so the **Vercel bot comments on every PR** with the preview links; the PR template and the README show the **production** URLs next to them (no extra workflow needed). Preview deployments use their own DB name (`vendora_preview`).
- **Task C — outside services**: every change a third-party service needs for production (Google redirect URI, Telegram Allowed URLs, MockGateway URLs…), each one tried live (table in task 13C).
- **Task D — verify and owner handoff**: Gmail delivery tested (sign-up code arrives), live Pusher updates, a full purchase with a MockGateway test card, auto-process tick observed, `pnpm db:seed:demo` run against production (guarded by a confirm flag), admin password changed, README production section filled.

## 17. Repository, tooling and workflow

As inventory-app §17, with the GitHub repo `vendora-app` (public: owner decision 2026-12-15):

- Root: pnpm workspace for management only (`sharedWorkspaceLockfile: false`), Husky + lint-staged + commitlint (plain sentence-case messages, no `type(scope):` prefix), Prettier for root files, `scripts/doc.sh` (PRD section printer) and `scripts/check.sh`, `.claude/` settings and hooks (guardrails, env-file block, format-on-edit, typecheck-on-stop, start-task injection; tested by `pnpm test:hooks`), Matt Pocock skills config in `docs/agents/`.
- **`graphify-out/` is in `.gitignore`** (root and both apps), built locally with `graphify update .`.
- Both apps: `typecheck`, `lint`, `format`, `format:check`, `build`, `test` scripts; each installs and builds standalone.
- Workflow: **one step = one branch = one PR** (server + client vertical slice), owner approves every merge, squash-merge, never push to `main`, never rebase pushed work.
- Ponytail and Graphify skills are used in every task (CLAUDE.md says so).

### 17.1 CI (GitHub Actions)

`.github/workflows/ci.yml` on PRs to `main` and pushes to `main`, hardened as inventory-app §17.3 (pinned actions, least privilege, concurrency, timeouts, path filter per app). **Three required checks**, each running for both apps (matrix `app: [client, server]`, skipped for an app that didn't change):

1. **typecheck** — `pnpm typecheck`
2. **format** — `pnpm format:check` (lint runs in the git hooks and in `scripts/check.sh`, not as a CI check, per the owner's 3-check list)
3. **test** — `pnpm test` (server: Vitest + mongodb-memory-server; client: Vitest + `i18n:check`)

Plus the aggregate `ci-ok`. Commit messages and PR titles are plain sentence case; every PR has a `feature` / `refactor` / `bug` label and the owner as assignee (owner decision 2026-12-15). Vercel builds every PR (preview), so a broken build also shows on the PR.

## 18. Testing and quality

### 18.1 Server

Vitest + Supertest against mongodb-memory-server (replica set). Every endpoint has integration tests for success, validation, permissions/scoping and its main errors. **Must-have** unit/integration tests for the money and state rules: checkout reservation and expiry, payment webhook idempotency, ledger balances (deposit, payment, commission, release, cancel/refund, withdrawal), discount distribution and funding, auto-process transitions (including "admin acted first" no-op and setting turned off), merge, variant/spec validation, search normalization.

### 18.2 Client

Vitest + Testing Library for components with logic (filters ↔ URL, variant picker, cart line warnings, l10n field, countdown, money/number formatting per locale). `i18n:check` for message keys. Playwright smoke tests (local, not in CI): browse → add to cart → wallet checkout → status advances; become seller → create offer.

### 18.3 Demo seed

**Demo sales never run out** (owner, 2026-12-20): seeded sales have `saleRepeats`; when one ends, the next request for the deals starts it again with an end within 7 days. A sale a seller sets never repeats.

`pnpm db:seed:demo` resets to deterministic demo data: **categories and brands modeled on Amazon.com's public department tree and real brand names** (e.g. Electronics → Cell Phones / Laptops / Headphones / Cameras / Wearables; Clothing, Shoes & Jewelry → Men / Women / Shoes; Home & Kitchen; Beauty; Sports & Outdoors; Toys & Games; Books), ~8 top categories / ~30 leaf categories with attributes (built: the 7 top / 26 leaf tree of the canvas board `MobileCategories`, plus a TVs leaf under Electronics the owner added 2026-12-18), ~20 real brands (built: 22, e.g. Apple, Samsung, Nike, Puma, Panasonic, Bosch, Olay, Mattel; names only, no logos), ~300 real products whose photos are the brands' own product shots, transparent WebP with sources in `server/seed/images/LICENSES.md` (owner decision 2026-12-15, §19.3 q3; built: 313, each with two images, the cover and a second view or close-up; brands whose sites refuse automated downloads are left out until their photos exist), ~300 products with variants and translations (all 4 locales for categories/brands and the top ~50 products), Vendora + 6 seller stores with offers and price history, sales windows (some ending soon), users with orders in every status, reviews, Q&A, lists, notifications, discount codes, banners. Demo logins printed by the seed and listed in the README (admin from `SEED_ADMIN_*`; TechHub seller `mehranamanollah3040@gmail.com` / `seller`; other sellers and `user@example.com` with password `Password123!`).

**When it's built** (owner decision 2026-12-15): the demo database exists from **Phase 0** (steps 0F–0G): users, stores, the category tree with attributes, brands, settings, ~300 products with variants, offers, price history, images and banners, written as plain data files from the §3 shapes and inserted before the models exist. Each later step that adds a model adds a test that loads the seeded documents through it. Activity data that must match the money rules (orders, ledger, reviews, Q&A, lists, notifications, codes) is added through the real services in the phase that builds each feature, and completed in Phase 17.

## 19. Decisions, risks, open questions

### 19.1 Decisions (PRD interview, 2026-12-12)

| #   | Decision                                                                                                                                                                                                                                                    |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | One shared catalog Product + per-store Offers per Variant; no duplicate products (merge tool for admins).                                                                                                                                                   |
| D2  | Seller-created products and edit suggestions need admin approval; auto-process can approve them.                                                                                                                                                            |
| D3  | Sellers may set price, sale, stock, warranty, ships-in, note, and which variants they sell (may add a variant from allowed options). Identity attributes are locked; a different identity = a new product.                                                  |
| D4  | Variants per category (`isVariant` attributes); offers are per variant.                                                                                                                                                                                     |
| D5  | One order, one payment, one shipment per store, each with its own status, fee and commission.                                                                                                                                                               |
| D6  | Payments via **MockGateway, Stripe template** (PaymentIntents + webhooks); set up in its step.                                                                                                                                                              |
| D7  | Seller money is `pending` until delivered, then `available`; simulated withdrawals with approval.                                                                                                                                                           |
| D8  | Buyers can cancel a shipment before `sending`; refunds go to the wallet. Stores show a return window (`Store.returnDays`), but the return-request flow is not designed yet (§19.3).                                                                         |
| D9  | All admins are equal (except: not yourself, not the last admin).                                                                                                                                                                                            |
| D10 | Auto-process runs on **Upstash QStash** delayed messages (Vercel serverless has no background loop).                                                                                                                                                        |
| D11 | Catalog content is translatable (`L10n`, en required, fallback to en); "Translate all" uses **Gemini free tier**, reviewed before save.                                                                                                                     |
| D12 | Maps: Leaflet + OpenStreetMap + Nominatim (proxied by the server).                                                                                                                                                                                          |
| D13 | Discount codes: percent/fixed, limits, scope; platform codes (platform pays) and seller codes (seller pays).                                                                                                                                                |
| D14 | Shipping: one platform flat fee per shipment (optional free-over threshold), 100% platform.                                                                                                                                                                 |
| D15 | Notifications in-app only (bell + page + Pusher), toggles per category.                                                                                                                                                                                     |
| D16 | Any signed-in user can review; buyers get a badge. Anyone signed in can ask/answer; badges for admin/seller/buyer.                                                                                                                                          |
| D17 | Latest visits: 7 days, newest 20.                                                                                                                                                                                                                           |
| D18 | Search suggests products, categories and brands, plus recent and trending searches.                                                                                                                                                                         |
| D19 | Storefront extras: flash deals with countdown, public store pages, compare, price history.                                                                                                                                                                  |
| D20 | Auth, repo layout, tooling, workflow and deploy pattern copied from inventory-app.                                                                                                                                                                          |
| D21 | Locales en (default, no URL prefix), fa, ar, ckb; RTL font Yekan Bakh; Persian digits in all RTL locales; Solar Hijri dates in fa.                                                                                                                          |
| D22 | CI has three checks: typecheck, format, test (both apps).                                                                                                                                                                                                   |
| D23 | Commission rate default 5%, admin-configurable, snapshotted per shipment; Vendora sales have 0% (all platform).                                                                                                                                             |
| D24 | Light theme only: no dark mode. Product photos are transparent PNG/WebP (§14.8), shown on white.                                                                                                                                                            |
| D25 | Sellers own their shipments' status (admins only for Vendora); auto-process still advances them and the seller can act by hand at any time. `sending` carries a tracking number (generated, editable) shown to the buyer (§4.13, §4.13.1).                  |
| D26 | Vendora acts like any other seller: every store setting a seller has (e.g. `returnDays`), admins set for Vendora (approved 2026-12-14).                                                                                                                     |
| D27 | Voice search listens in the site's current language (owner, 2026-12-19); it uses the browser's speech recognition, so no paid service, and our server only matches the words to the catalog, asking Gemini (free tier) when that leaves words over (§4.18). |

### 19.2 Accepted risks

- **R1** Anyone can become admin via auto-approval and change or wipe demo data. Mitigation: "Reset demo data" in admin settings + `db:seed:demo`.
- **R2** Free-tier quotas (QStash, Pusher, MockGateway 500 payments/month, Gemini) can run out under heavy testing; each degrades gracefully (§8.2, §4.20) and admins can still act by hand.
- **R3** Search is regex-based (§4.18); fine for the demo catalog size.
- **R4** Nominatim public instance is rate-limited and best-effort.
- **R5** Card refunds go to the wallet, not back to the card (simulation).

### 19.3 Open questions (non-blocking, answered in the step that needs them)

1. ~~MockGateway return-URL query params~~ **Answered in 7D:** it adds `payment_intent`, `payment_intent_client_secret` and `redirect_status` (`succeeded` or `failed`) to our own `/checkout/result?order=<id>`. Never trusted: the result comes from verify or the webhook. A declined card can be tried again on the same payment.
2. Exact free-tier numbers for Gemini and Vercel Blob at setup time (Pusher and QStash: §8).
3. ~~Demo product images~~ **Answered 2026-12-15 (owner):** the brands' own product shots (plain product, no text, badges or watermarks), made transparent and committed as WebP under `server/seed/images/<product-slug>.webp`, with each source listed in `server/seed/images/LICENSES.md` (rights stay with each brand; non-commercial demo). Brands whose sites refuse automated requests get products only when the owner provides their images.
4. Final logo files (SVG + app icons) for "Vendora": direction approved in the UI demo canvas; exported in Phase 0.
5. **Returns flow**: stores now set a return window (`Store.returnDays`, §3.5), but buyers have no "Request a return" flow yet (order page → reason → seller approves → refund to wallet). Design it, or keep the window informational.
6. **AI review summary** storage and refresh (the product page pill, the compare verdict's pros/cons): not specified yet (Gemini, cached per product).
7. **Price alert**: the product page action rail has a "Price alert" button (§12.4), but no behavior or data is defined (who is notified, when, where alerts are listed). Decided in step 15C.

## 20. Roadmap

Phases by page area, in build order (rewritten 2026-12-15 with the owner). Each **task** in `docs/tasks/` is one page (or one clear feature), desktop and phone together, server and client together, one PR. The result of every task is the approved canvas design (§12.0).

| #   | Phase                    | Tasks (one page each)                                                                                                                                                                                                            |
| --- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 00  | Foundation               | repo + tooling, CI + Claude setup, server scaffold, client scaffold + i18n, design system (incl. Sonner toasts, `AnimatedNumber`), demo database (catalog tree; products, offers, images), credentials for every outside service |
| 01  | Auth pages               | sign in + code, sign up, Google + Telegram, forgot + reset password (with the auth emails)                                                                                                                                       |
| 02  | Storefront shell         | header + phone bars + footer + language, live notifications + bell, deliver-to picker, mega menu + Categories tab, not found / error                                                                                             |
| 03  | Home                     | top half (hero, categories, flash deals, product card), bottom half (rows, recently viewed, brands, stores)                                                                                                                      |
| 04  | Product lists and search | product list, filters, search, category + brand pages, flash deals                                                                                                                                                               |
| 05  | Single product           | top + buy box, details + price history, reviews, questions + answers, save to lists, compare                                                                                                                                     |
| 06  | Stores                   | stores list, store page                                                                                                                                                                                                          |
| 07  | Cart and checkout        | cart + mini-cart, address step, shipping step + orders, payment (ledger, MockGateway, codes), result pages                                                                                                                       |
| 08  | User panel               | shell + phone home, dashboard, orders, order detail, wallet, lists, recent visits, addresses, reviews & questions, notifications, become a partner, profile & security                                                           |
| 09  | Seller panel             | shell + dashboard, sell a product, create a product, my offers, my products, shipments, earnings, discount codes, reviews & questions, store settings                                                                            |
| 10  | Admin panel              | shell + dashboard, orders, products, edit suggestions, reviews & Q&A, categories, brands, Vendora offers, requests, users, stores, discount codes, finance, home content, settings, audit log                                    |
| 11  | Auto-process             | engine + admin timers, shipments, approvals                                                                                                                                                                                      |
| 12  | Demo data and polish     | full demo activity, translations pass, design / motion / a11y pass, Digikala catalog as the seed                                                                                                                                 |
| 13  | Deploy                   | server, client, verify + handoff (§16.3)                                                                                                                                                                                         |

Definition of done per task: as inventory-app §20.3 (server endpoints per §7 with tests; client pages per §12 with all states, all 4 locales; works end to end for every role it touches; checks green; demo seed updated; PRD updated if behavior changed; one PR approved by the owner).
