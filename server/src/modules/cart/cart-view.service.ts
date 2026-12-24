import { trusted } from "mongoose";

import { localize, type Locale } from "../../lib/locale.js";
import {
  availableOf,
  Offer,
  type OfferFields,
} from "../catalog/offer.model.js";
import { priceAt } from "../catalog/product-card.service.js";
import { Product } from "../catalog/product.model.js";
import { describeVariants } from "../catalog/variant-label.service.js";
import { readSettings, type Settings } from "../settings/settings.service.js";
import { Store } from "../stores/store.model.js";
import { MAX_QTY } from "./cart.limits.js";
import type { CartItem, PublicCart } from "./cart.types.js";

const SAVED_SHOWN = 20;

/** What one shipment costs to send (PRD §4.11). */
const shippingFeeOf = (subtotal: number, settings: Settings) =>
  settings.freeShippingOver !== null && subtotal >= settings.freeShippingOver
    ? 0
    : settings.shippingFee;

/** The offers of `ids`, each with how many can be bought now: none when it is
 * paused, its product isn't public or its store is closed. */
export async function offersOf(ids: CartItem["offerId"][]) {
  const offers = await Offer.find({ _id: trusted({ $in: ids }) }).lean();
  const [products, stores] = await Promise.all([
    Product.find({ _id: trusted({ $in: offers.map((o) => o.productId) }) })
      .select("title slug images categoryId brandId variantAxes status colors")
      .lean(),
    Store.find({ _id: trusted({ $in: offers.map((o) => o.storeId) }) })
      .select("name slug isPlatform logo status")
      .lean(),
  ]);
  const found = offers.flatMap((offer) => {
    const product = products.find((p) => p._id.equals(offer.productId));
    const store = stores.find((s) => s._id.equals(offer.storeId));
    if (!product || !store) return [];
    const open =
      offer.status === "active" &&
      product.status === "approved" &&
      store.status === "active";
    const stock = open ? availableOf(offer) : 0;
    return [{ offer, product, store, stock }];
  });
  return new Map(found.map((f) => [f.offer._id.toHexString(), f]));
}

/** The cart as shown: checked against today's prices and stock on every read
 * (PRD §4.8). A line whose offer was deleted has nothing left to show. */
export async function viewCart(
  items: CartItem[],
  savedIds: OfferFields["_id"][],
  locale: Locale,
): Promise<PublicCart> {
  const [found, settings] = await Promise.all([
    offersOf([...items.map((i) => i.offerId), ...savedIds]),
    readSettings(),
  ]);
  const all = [...found.values()];
  const describe = await describeVariants(all, locale);

  const now = new Date();
  const show = ({ offer, product, stock }: (typeof all)[number]) => {
    const { label, hex, image } = describe(offer, product);
    const price = priceAt(now, offer);
    return {
      offerId: offer._id.toHexString(),
      product: {
        id: product._id.toHexString(),
        slug: product.slug,
        title: localize(product.title, locale),
        image,
      },
      variant: { id: offer.variantId.toHexString(), label, hex },
      price,
      oldPrice: price < offer.price ? offer.price : null,
      discountPct: Math.round(((offer.price - price) / offer.price) * 100),
      stock,
    };
  };

  const lines = items.flatMap((item) => {
    const f = found.get(item.offerId.toHexString());
    if (!f) return [];
    const max = Math.min(f.stock, MAX_QTY);
    const shown = show(f);
    return [
      {
        store: f.store,
        shipsInDays: f.offer.shipsInDays,
        line: {
          ...shown,
          qty: max > 0 ? Math.min(item.qty, max) : item.qty,
          max,
          lowered: max > 0 && item.qty > max,
          priceWas: shown.price === item.price ? null : item.price,
          warrantyMonths: f.offer.warranty.months,
        },
      },
    ];
  });

  const sum = (of: typeof lines, amount: (l: (typeof lines)[0]) => number) =>
    of.reduce((total, l) => total + amount(l), 0);
  const priceOf = (l: (typeof lines)[0]) => l.line.price * l.line.qty;
  const shipments = [...Map.groupBy(lines, (l) => l.store.slug).values()].map(
    (group) => {
      const { store } = group[0]!;
      const live = group.filter((l) => l.line.stock > 0);
      const subtotal = sum(live, priceOf);
      return {
        store: {
          slug: store.slug,
          name: store.name,
          isPlatform: store.isPlatform,
          logo: store.logo ?? null,
        },
        subtotal,
        shippingFee: live.length > 0 ? shippingFeeOf(subtotal, settings) : 0,
        shipsInDays: Math.max(0, ...live.map((l) => l.shipsInDays)),
        lines: group.map((l) => l.line),
      };
    },
  );

  const live = lines.filter((l) => l.line.stock > 0);
  const list = sum(
    live,
    ({ line }) => (line.oldPrice ?? line.price) * line.qty,
  );
  const subtotal = sum(live, priceOf);
  const shipping = shipments.reduce((total, s) => total + s.shippingFee, 0);
  return {
    shipments,
    totals: {
      itemCount: sum(live, (l) => l.line.qty),
      items: list,
      discount: list - subtotal,
      shipping,
      total: subtotal + shipping,
    },
    freeShippingOver: settings.freeShippingOver,
    saved: savedIds
      .flatMap((id) => {
        const f = found.get(id.toHexString());
        return f?.product.status === "approved" ? [show(f)] : [];
      })
      .slice(0, SAVED_SHOWN),
  };
}
