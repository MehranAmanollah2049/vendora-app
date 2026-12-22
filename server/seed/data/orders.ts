// Delivered orders (PRD §3.11) behind the buyers' reviews, and a few nobody
// has reviewed yet, so "Write a review" on a store's page has something to
// offer. shortcut: one product each and no ledger entries; 12A makes orders in
// every status through the services.
import type { Types } from "mongoose";

import type { OrderFields } from "../../src/modules/orders/order.model.js";
import type { ShipmentFields } from "../../src/modules/orders/shipment.model.js";
import type { SeedContext } from "../context.js";
import { DAY, oid, prng, SEED } from "../ids.js";
import type { AddressDoc } from "./addresses.js";
import type { CategoryDoc } from "./categories.js";
import type { ReviewDoc } from "./community.js";
import { effectivePrice, type OfferDoc } from "./offers.js";
import type { ProductDoc, VariantDoc } from "./products.js";
import type { buildSettings } from "./settings.js";
import type { StoreDoc } from "./stores.js";

/** What `user@example.com` received and hasn't reviewed: the store, and how
 * many days ago. */
const TO_REVIEW: [store: string, days: number][] = [
  ["techhub", 4],
  ["techhub", 19],
  ["vendora", 9],
  ["gadget-corner", 12],
];

export function buildOrders(
  ctx: SeedContext,
  data: {
    products: ProductDoc[];
    variants: VariantDoc[];
    offers: OfferDoc[];
    categories: CategoryDoc[];
    stores: StoreDoc[];
    addresses: AddressDoc[];
    settings: ReturnType<typeof buildSettings>;
    /** Those of buyers get their store and variant here. */
    reviews: ReviewDoc[];
  },
): { orders: OrderFields[]; shipments: ShipmentFields[] } {
  const random = prng(SEED + 9);
  const [settings] = data.settings;
  const categoryOf = new Map(data.categories.map((c) => [String(c._id), c]));
  const productOf = new Map(data.products.map((p) => [String(p._id), p]));
  const variantOf = new Map(data.variants.map((v) => [String(v._id), v]));
  const active = data.offers.filter((o) => o.status === "active");
  const offersOf = Map.groupBy(active, (o) => String(o.productId));

  /** "Black · 256 GB". */
  const labelOf = (product: ProductDoc, variant: VariantDoc) => {
    const leaf = categoryOf.get(String(product.categoryId))!;
    const defs = [...leaf.ancestors, leaf._id].flatMap(
      (id) => categoryOf.get(String(id))!.attributes,
    );
    return product.variantAxes
      .map((axis) => {
        const value = variant.attrs[axis]!;
        const options = defs.find((d) => d.key === axis)?.options;
        return options?.find((o) => o.value === value)?.label.en ?? value;
      })
      .join(" · ");
  };

  type Purchase = { userId: Types.ObjectId; offer: OfferDoc; at: Date };
  const purchases: Purchase[] = [];
  for (const review of data.reviews) {
    const sellers = offersOf.get(String(review.productId));
    if (!sellers || random() < 0.25) continue;
    const offer = sellers[Math.floor(random() * sellers.length)]!;
    Object.assign(review, {
      isBuyer: true,
      storeId: offer.storeId,
      variantLabel: labelOf(
        productOf.get(String(offer.productId))!,
        variantOf.get(String(offer.variantId))!,
      ),
    });
    purchases.push({
      userId: review.userId,
      offer,
      at: new Date(review.createdAt.getTime() - (1 + random() * 3) * DAY),
    });
  }

  const buyer = oid("user:user@example.com");
  const known = new Set(
    data.reviews
      .filter((r) => r.userId.equals(buyer))
      .map((r) => String(r.productId)),
  );
  for (const [store, days] of TO_REVIEW) {
    const offer = active.find(
      (o) =>
        o.storeId.equals(oid(`store:${store}`)) &&
        !known.has(String(o.productId)),
    )!;
    known.add(String(offer.productId));
    purchases.push({
      userId: buyer,
      offer,
      at: new Date(ctx.now.getTime() - days * DAY),
    });
  }

  const orders: OrderFields[] = [];
  const shipments: ShipmentFields[] = [];
  purchases.sort((a, b) => a.at.getTime() - b.at.getTime());
  purchases.forEach(({ userId, offer, at }, i) => {
    const key = `${userId.toHexString()}:${offer.productId.toHexString()}`;
    const orderId = oid(`order:${key}`);
    const product = productOf.get(String(offer.productId))!;
    const store = data.stores.find((s) => s._id.equals(offer.storeId))!;
    const a = data.addresses.find((x) => x.userId.equals(userId))!;
    const price = effectivePrice(offer, ctx.now);
    const free = price >= settings!.freeShippingOver;
    const shippingFee = free ? 0 : settings!.shippingFee;
    const commissionRate = store.isPlatform ? 0 : settings!.commissionRate;
    const commission = Math.round(price * commissionRate);
    const daysBefore = (days: number) => new Date(at.getTime() - days * DAY);
    const createdAt = daysBefore(3);
    const stamps = { createdAt, updatedAt: at };
    orders.push({
      _id: orderId,
      number: `VD-${String(createdAt.getUTCFullYear()).slice(2)}-${String(i + 1).padStart(6, "0")}`,
      userId,
      address: {
        label: a.label,
        recipientName: a.recipientName,
        phone: a.phone,
        country: a.country,
        city: a.city,
        line1: a.line1,
        ...(a.line2 && { line2: a.line2 }),
      },
      totals: {
        itemsSubtotal: price,
        discount: 0,
        shipping: shippingFee,
        total: price + shippingFee,
      },
      payment: { method: "gateway", status: "paid", paidAt: createdAt },
      status: "completed",
      expiresAt: new Date(
        createdAt.getTime() + settings!.paymentTimeoutMin * 60_000,
      ),
      ...stamps,
    });
    shipments.push({
      _id: oid(`shipment:${key}`),
      orderId,
      storeId: offer.storeId,
      items: [
        {
          offerId: offer._id,
          productId: offer.productId,
          variantId: offer.variantId,
          title: product.title,
          image: product.images[0]!.url,
          variantLabel: labelOf(
            product,
            variantOf.get(String(offer.variantId))!,
          ),
          unitPrice: price,
          qty: 1,
        },
      ],
      subtotal: price,
      sellerDiscount: 0,
      platformDiscount: 0,
      shippingFee,
      commissionRate,
      commission,
      sellerNet: price - commission,
      arriveBy: at,
      status: "delivered",
      history: [
        { status: "paid", at: createdAt, by: "buyer" },
        { status: "checking", at: daysBefore(2), by: "auto" },
        { status: "sending", at: daysBefore(1), by: "auto" },
        { status: "delivered", at, by: "auto" },
      ],
      ...stamps,
    });
  });
  return { orders, shipments };
}
