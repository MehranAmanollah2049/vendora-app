# Vendora

The language of a multi-store marketplace: one shared catalog, many **Stores** selling it through **Offers**, buyers paying through a simulated gateway, and an **Auto-process** that plays the humans who would normally approve and ship.

## Language

### People

**Guest**:
Someone browsing without signing in. A **Guest** can keep a local **Cart** that merges into theirs at sign-in.
_Avoid_: Visitor, anonymous user

**User**:
Anyone with an account. Every account starts as a **User**, and **Sellers** and **Admins** are still **Users** who can buy.
_Avoid_: Customer, member, account

**Seller**:
A **User** who owns one **Store**, after their **Seller request** was approved.
_Avoid_: Vendor, merchant, shop owner

**Admin**:
A **User** who runs the marketplace and manages the **Vendora store**. All **Admins** are equal.
_Avoid_: Superuser, moderator, staff

**Request**:
A **User**'s application to become a **Seller** (a **Seller request**) or an **Admin** (an **Admin request**), approved or rejected by an **Admin** or the **Auto-process**.
_Avoid_: Application, upgrade

### Catalog

**Category**:
A node of the catalog tree (at most 3 levels). It defines **Attributes**, which its children inherit. **Products** live only in a leaf **Category**.
_Avoid_: Department, section, type

**Attribute**:
A named property a **Category** defines for its **Products** (`AttributeDef`), such as RAM or color. Its values on a **Product** are its specs.
_Avoid_: Field, property, feature

**Identity attribute**:
An **Attribute** that, if changed, makes it a different **Product** (a phone's model, a laptop's CPU). **Sellers** can't change it.
_Avoid_: Key attribute

**Variant axis**:
An **Attribute** a **Product** varies along, such as color or storage.
_Avoid_: Option, dimension

**Brand**:
The maker a **Product** is sold under (Apple, Nike). Not a **Store**.
_Avoid_: Manufacturer, label

**Product**:
The one shared catalog entry for a real-world product, whoever sells it. A duplicate is **Merged** into the original, never kept.
_Avoid_: Listing, item, article

**Variant**:
One buyable version of a **Product**, one value per **Variant axis** (black, 256 GB). A **Product** with no axes has exactly one **Variant**.
_Avoid_: SKU, option, model

**Merge**:
An **Admin** folding a duplicate **Product** into the original: its **Variants**, **Offers**, reviews and favorites move over, and its old URLs redirect.
_Avoid_: Combine, dedupe

**Edit suggestion**:
A **Seller**'s proposed change to a **Product**'s non-identity content, applied only once approved.
_Avoid_: Edit request, proposal

**Product submission**:
A new **Product** a **Seller** creates; it stays `pending` until approved.
_Avoid_: Draft, new listing

### Selling

**Store**:
A place that sells: the **Vendora store** or one **Seller**'s store. Each has its own **Offers**, **Shipments** and **Earnings**.
_Avoid_: Shop, seller (for the place), vendor

**Vendora store**:
The platform's own **Store**, run by every **Admin**. It pays no **Commission**: all its money goes to the platform.
_Avoid_: Platform shop, official store

**Offer**:
One **Store** selling one **Variant**, with its own price, sale, stock, warranty and shipping time. At most one per **Store** per **Variant**.
_Avoid_: Listing, product (for what a store sells), inventory

**Effective price**:
What an **Offer** costs right now: its sale price while the sale window is open, else its price.
_Avoid_: Current price, final price

**Commission**:
The platform's share of a **Seller**'s sale (default 5%), taken from each **Shipment**.
_Avoid_: Fee, cut

**Story**:
A photo or short video a **Store** posts to the home page for 24 hours, optionally tagging some of its products for the Shop button.
_Avoid_: Post, status, reel

**Highlight**:
A named set of a **Store**'s **Stories** kept on its store page after their 24 hours.
_Avoid_: Album, saved stories

**Drawn story**:
A **Story** about one product, drawn from its cut-out photo, title and price in a style (spotlight, deal, fresh, pick, few) instead of an uploaded photo. The demo seed and the **Story generator** write them.
_Avoid_: Template, auto story

**Story generator**:
The job that writes a batch of **Drawn stories** for random **Stores** every 36 hours, so the home row stays alive without real **Sellers**.
_Avoid_: Bot, story cron

### Buying

**Cart**:
The **Offers** a **User** is about to buy, with quantities.
_Avoid_: Basket, bag

**Order**:
One checkout: one payment, split into one **Shipment** per **Store**.
_Avoid_: Purchase, checkout (for the record)

**Shipment**:
The part of an **Order** that one **Store** sends, with its own status (`paid → checking → sending → delivered`), shipping fee and **Commission**.
_Avoid_: Delivery, package, sub-order

**Discount code**:
A code that lowers an **Order**'s total. A platform code is funded by the platform; a seller code by that **Seller**'s **Store**.
_Avoid_: Coupon, voucher, promo

### Money

**MockGateway**:
The simulated payment provider. No real money moves.
_Avoid_: Stripe, payment provider (for this one)

**Ledger**:
The immutable record of every money movement. A balance changes only by appending a **Ledger entry**, never by editing one.
_Avoid_: Transactions, history

**Ledger entry**:
One append-only change to one **Account** bucket, with the balance after it.
_Avoid_: Transaction, record

**Account**:
A balance owned by a **User** (their **Wallet**), a **Store** (its **Earnings**) or the platform, with `available` and `pending` buckets.
_Avoid_: Balance, purse

**Wallet**:
A **User**'s **Account**: money they can pay with, topped up by deposits and refunds.
_Avoid_: Credit, balance

**Earnings**:
A **Store**'s **Account**: `pending` until the **Shipment** is delivered, then `available` to withdraw.
_Avoid_: Revenue, income, payout balance

**Withdrawal**:
A **Seller** taking `available` **Earnings** out to a (fake) bank account, after approval.
_Avoid_: Payout, cash-out

### Simulation

**Auto-process**:
The **Admin** setting that makes waiting items move by themselves after a set interval: **Shipments** advance, and **Requests**, **Product submissions**, **Edit suggestions**, **Withdrawals**, reviews and questions are approved. Manual action always stays available.
_Avoid_: Automation, bot, cron

### Planning

These words describe how the work is planned in `docs/tasks/`, not the marketplace itself.

**Phase**:
One area of the app (Home, User panel…), delivered as a series of **Tasks**.
_Avoid_: Milestone, epic, sprint

**Task**:
One page or clear feature of a **Phase**, desktop and phone, server and client together: one branch, one PR.
_Avoid_: Step, ticket, issue, story

**Checkbox**:
One concrete change inside a **Task**, tagged with who or what it touches.
_Avoid_: Sub-task, todo, ticket
