# Phase 07: Cart and checkout

> **Goal:** a buyer can fill a cart, check out in 3 steps, pay from the wallet or by (mock) card and land on the result pages. This creates the orders that the panels work on.
> **PRD:** §4.4, §4.8–4.12, §4.14, §4.22, §3.10–3.13, §12.5, §8.2. Payments go through MockGateway only.

---

## Task 7A: Cart and mini-cart

Branch `feat/7a-cart` · PR `Cart page, mini-cart and guest cart`

Boards: `Cart`, `CartEmpty`, `MobileCart`, `MobileCartEmpty`, `HeaderMiniCart`, `HeaderMiniCartEmpty`, `MobileToastsUndo`

- [x] **7A.1** `server`: Cart (§3.10): add / change / remove, guest cart merge on sign-in, revalidation (price and stock changes), Saved for later (uses 5E lists).
- [x] **7A.2** `client`: Add to cart → quantity stepper in the buy box and sticky bar; `/cart` (lines by store, ⋯ menu, summary, Saved for later); header mini-cart + empty state; Undo toasts.
- [x] **7A.3** `client`: The home shipping card (3A) reads the cart: total, progress bar and "$N to go"; until then it always says the cart is empty.

**Done when:** a guest cart survives sign-in; every cart board matches.

---

## Task 7B: Checkout, address step

Branch `feat/7b-checkout-address` · PR `Address step and map picker`

Boards: `Checkout`, `CheckoutNewAddress`, `MobileCheckout`, `MobileCheckoutNewAddress`

- [x] **7B.1** `server`: Address create / edit with the map picker data (§4.22, Nominatim with our user agent).
- [x] **7B.2** `client`: Step bar (`widgets/checkout/step-bar.tsx`, only the cart step so far), address radio cards, new address with the Leaflet map (full-screen sheet on phones), the shared `AddressForm` reused in 8H.

**Done when:** a buyer adds an address on the map and continues.

---

## Task 7C: Checkout, shipping step and order creation

Branch `feat/7c-checkout-shipping` · PR `Shipping step and order reservation`

Boards: `CheckoutShipping`, `CheckoutChanged`, `MobileCheckoutShipping`

> From 7A: the product page and lists still show the full `stock`; once orders reserve it, they have to subtract `reserved` as the cart does (`offersOf` in `server/src/modules/cart/cart-view.service.ts`). The fee rule is `shippingFeeOf` in the same file.
>
> From 7B: `/checkout?step=shipping` opens after the address step and shows only the "Deliver to" card (`views/checkout/checkout-view.tsx`). Add the shipments there and give it the summary with the way on to payment.
>
> From 6B: small Order and Shipment models exist (`server/src/modules/orders`) with seeded deliveries, only what reviews need. Extend them to §3.11 here.

- [x] **7C.1** `server`: Order + shipments per store (§3.11), shipping fee rules (§4.11), stock reservation with the payment timeout and the expiry job (§4.9).
- [x] **7C.3** `server`: Count units into `Offer.saleSold` when an order takes them during a sale (and back on cancel); a new sale starts at 0. It fills the "N% sold" bar on flash deals (3A).
- [x] **7C.2** `client`: Shipments per store with fees, the "cart changed" state, continue to payment.

**Done when:** an unpaid order holds stock and expires on time.

---

## Task 7D: Checkout, payment step

Branch `feat/7d-checkout-payment` · PR `Wallet and card payment`

Boards: `CheckoutPayment`, `CheckoutWallet`, `MobileCheckoutPayment`

> From 7C: `POST /checkout` (`server/src/modules/orders/checkout.service.ts`) makes the unpaid order; add `wallet` to its `paymentMethod`, the discount code and `paymentUrl`. Paying moves `reserved` to sold: add that helper to `catalog/offer-stock.service.ts`. The client has no Pay button yet: `?step=payment` shows only the "Deliver to" card. On `409 CART_CHANGED` put `details.cart` in the cart's query, and show `ChangedDialog` with `changesOf(seen, details.cart)`.

- [ ] **7D.1** `owner`: MockGateway: keys, redirect URL and webhook come from 0H; while testing payments keep `mockgateway listen` running. First check the gateway's settings against guide G in 0H: webhook URL from the CLI, the `X-API-Key` header, the webhook selected, the redirect URL.
- [ ] **7D.2** `server`: Accounts + immutable ledger (§3.12), wallet payment, card payment through MockGateway (webhook checked by its `X-API-Key` password, §6, + verify), discount code apply (§4.14).
- [ ] **7D.3** `client`: Wallet and card radio cards (short wallet greyed with Top up), discount code row, "Pay $X".
- [ ] **7D.4** `client`: The home wallet card (3A) shows the real balance, live; until then it is always $0.00.

**Done when:** paying by wallet and by mock card marks the order paid and writes balanced ledger entries.

---

## Task 7E: Result pages

Branch `feat/7e-checkout-results` · PR `Success, pending, failed and expired`

Boards: `CheckoutSuccess`, `CheckoutPending`, `CheckoutFailed`, `CheckoutExpired`, `MobileCheckoutSuccess`, `MobileCheckoutFailed`

- [ ] **7E.1** `server`: Order status endpoint for the result page; paid / failed / expired notifications.
- [ ] **7E.2** `client`: The four result pages, live update from pending to paid.

**Done when:** every result state can be reached and matches its board.
