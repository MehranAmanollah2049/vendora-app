// Delivered orders (PRD §3.11) behind the buyers' reviews, a few nobody
// has reviewed yet, so "Write a review" on a store's page has something to
// offer, and two on the way for the dashboard. shortcut: one product each and no ledger entries; 12A makes orders in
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

/** What `user@example.com` has on the way: hours ago, and per shipment the
 * store and how far it got. */
const ON_THE_WAY: [
  hours: number,
  shipments: [store: string, status: "paid" | "checking" | "sending"][],
][] = [
  [
    30,
    [
      ["vendora", "sending"],
      ["techhub", "checking"],
    ],
  ],
  [3, [["gadget-corner", "paid"]]],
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
  const shipmentOf = (
    key: string,
    orderId: Types.ObjectId,
    offer: OfferDoc,
    status: ShipmentFields["status"],
    history: ShipmentFields["history"],
    stamps: { createdAt: Date; updatedAt: Date },
  ): ShipmentFields => {
    const product = productOf.get(String(offer.productId))!;
    const store = data.stores.find((s) => s._id.equals(offer.storeId))!;
    const price = effectivePrice(offer, ctx.now);
    const shippingFee =
      price >= settings!.freeShippingOver ? 0 : settings!.shippingFee;
    const commissionRate = store.isPlatform ? 0 : settings!.commissionRate;
    const commission = Math.round(price * commissionRate);
    return {
      _id: oid(`shipment:${key}`),
      orderId,
      storeId: offer.storeId,
      items: [
        {
          offerId: offer._id,
          productId: offer.productId,
          variantId: offer.variantId,
          title: product.title,
          // The photo of the color bought (PRD §4.1.1).
          image:
            product.images[variantOf.get(String(offer.variantId))!.image]!.url,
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
      arriveBy: new Date(stamps.createdAt.getTime() + 4 * DAY),
      status,
      history,
      ...(status === "sending" && {
        tracking: {
          number: `VX${String(Math.floor(random() * 1e10)).padStart(10, "0")}`,
          carrier: "Vendora Express",
          setAt: history.at(-1)!.at,
          by: "auto" as const,
        },
      }),
      ...stamps,
    };
  };
  const orderOf = (
    key: string,
    userId: Types.ObjectId,
    lines: ShipmentFields[],
    status: OrderFields["status"],
    stamps: { createdAt: Date; updatedAt: Date },
  ): OrderFields => {
    const { createdAt } = stamps;
    const a = data.addresses.find((x) => x.userId.equals(userId))!;
    const itemsSubtotal = lines.reduce((sum, l) => sum + l.subtotal, 0);
    const shipping = lines.reduce((sum, l) => sum + l.shippingFee, 0);
    return {
      _id: oid(`order:${key}`),
      number: `VD-${String(createdAt.getUTCFullYear()).slice(2)}-${String(orders.length + 1).padStart(6, "0")}`,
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
        itemsSubtotal,
        discount: 0,
        shipping,
        total: itemsSubtotal + shipping,
      },
      payment: { method: "gateway", status: "paid", paidAt: createdAt },
      status,
      expiresAt: new Date(
        createdAt.getTime() + settings!.paymentTimeoutMin * 60_000,
      ),
      ...stamps,
    };
  };

  purchases.sort((a, b) => a.at.getTime() - b.at.getTime());
  for (const { userId, offer, at } of purchases) {
    const key = `${userId.toHexString()}:${offer.productId.toHexString()}`;
    const daysBefore = (days: number) => new Date(at.getTime() - days * DAY);
    const createdAt = daysBefore(3);
    const stamps = { createdAt, updatedAt: at };
    const line = shipmentOf(
      key,
      oid(`order:${key}`),
      offer,
      "delivered",
      [
        { status: "paid", at: createdAt, by: "buyer" },
        { status: "checking", at: daysBefore(2), by: "auto" },
        { status: "sending", at: daysBefore(1), by: "auto" },
        { status: "delivered", at, by: "auto" },
      ],
      stamps,
    );
    line.arriveBy = at;
    orders.push(orderOf(key, userId, [line], "completed", stamps));
    shipments.push(line);
  }

  // What the buyer has on the way, for the dashboard's Active orders.
  const STEPS = ["paid", "checking", "sending"] as const;
  const HOUR = DAY / 24;
  /** Hours after ordering each step was reached. */
  const AFTER = [0, 2, 20];
  ON_THE_WAY.forEach(([hours, stores], n) => {
    const key = `active:${n}`;
    const createdAt = new Date(ctx.now.getTime() - hours * HOUR);
    const stamps = { createdAt, updatedAt: createdAt };
    const lines = stores.map(([store, status], i) => {
      const offer = active.find(
        (o) =>
          o.storeId.equals(oid(`store:${store}`)) &&
          !known.has(String(o.productId)),
      )!;
      known.add(String(offer.productId));
      const history = STEPS.slice(0, STEPS.indexOf(status) + 1).map(
        (step, s) => ({
          status: step,
          at: new Date(createdAt.getTime() + AFTER[s]! * HOUR),
          by: s === 0 ? ("buyer" as const) : ("auto" as const),
        }),
      );
      return shipmentOf(
        `${key}:${i}`,
        oid(`order:${key}`),
        offer,
        status,
        history,
        {
          createdAt,
          updatedAt: history.at(-1)!.at,
        },
      );
    });
    orders.push(orderOf(key, buyer, lines, "paid", stamps));
    shipments.push(...lines);
  });
  return { orders, shipments };
}
