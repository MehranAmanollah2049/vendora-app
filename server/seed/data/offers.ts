// Offers (PRD §3.8) from Vendora and the 6 seller stores, and 180 days of
// price history (§3.21). Each store sells the leaves it specializes in;
// Vendora carries most of the catalog and everything nobody else sells.
import type { Types } from "mongoose";

import type { SeedContext } from "../context.js";
import { DAY, oid, prng, SEED, type L10n } from "../ids.js";
import { CATALOG } from "./catalog.js";
import type { ProductDoc, VariantDoc } from "./products.js";
import { basePrice } from "./products.js";

const STORE_LEAVES: Record<string, string[]> = {
  techhub: [
    "cell-phones",
    "cases-covers",
    "chargers-cables",
    "laptops",
    "laptop-accessories",
    "laptop-sleeves",
    "tvs",
    "wearables",
  ],
  "gadget-corner": [
    "headphones",
    "cameras",
    "wearables",
    "chargers-cables",
    "cases-covers",
  ],
  "urban-threads": ["mens-clothing", "womens-clothing"],
  "sole-society": ["mens-shoes", "womens-shoes"],
  "home-nest": [
    "cookware",
    "drinkware",
    "bathroom",
    "storage-organization",
    "lighting",
    "refrigerators",
    "washing-machines",
    "vacuums",
    "dishwashers",
    "skin-care",
    "natural-organic",
    "personal-care",
  ],
  "golden-thread": [
    "jewelry-rings",
    "jewelry-necklaces",
    "jewelry-earrings",
    "jewelry-bracelets",
    "bags-accessories",
  ],
};

const ELECTRONICS = new Set([
  "cell-phones",
  "cases-covers",
  "chargers-cables",
  "laptops",
  "tvs",
  "headphones",
  "cameras",
  "wearables",
  "laptop-accessories",
  "refrigerators",
  "washing-machines",
  "vacuums",
  "dishwashers",
]);

const NOTES: L10n[] = [
  {
    en: "Sealed box, original",
    fa: "جعبه پلمب، اصل",
    ar: "علبة مختومة، أصلي",
    ckb: "قوتووی داخراو، ڕەسەن",
  },
  {
    en: "Official regional warranty",
    fa: "گارانتی رسمی منطقه‌ای",
    ar: "ضمان إقليمي رسمي",
    ckb: "گەرەنتیی فەرمیی ناوچەیی",
  },
];

export type OfferDoc = {
  _id: Types.ObjectId;
  storeId: Types.ObjectId;
  productId: Types.ObjectId;
  variantId: Types.ObjectId;
  price: number;
  salePrice?: number;
  saleStartsAt?: Date;
  saleEndsAt?: Date;
  /** Units sold in this sale (the "64% sold" bar). */
  saleSold?: number;
  /** Starts again when it ends: the demo never runs out of deals. */
  saleRepeats?: boolean;
  stock: number;
  reserved: number;
  warranty: { months: number };
  shipsInDays: number;
  note?: L10n;
  status: "active" | "paused";
  createdAt: Date;
  updatedAt: Date;
};

export type PricePointDoc = {
  _id: Types.ObjectId;
  variantId: Types.ObjectId;
  productId: Types.ObjectId;
  day: string;
  minPrice: number;
  date: Date;
};

/** Prices end in .99: $129 → 12899 cents. */
const nineNine = (cents: number) =>
  Math.max(99, Math.round(cents / 100) * 100 - 1);

export const isOnSale = (o: OfferDoc, now: Date) =>
  o.salePrice !== undefined && o.saleStartsAt! <= now && now < o.saleEndsAt!;

export const effectivePrice = (o: OfferDoc, now: Date) =>
  isOnSale(o, now) ? o.salePrice! : o.price;

export function buildOffers(
  ctx: SeedContext,
  products: ProductDoc[],
  variants: VariantDoc[],
): OfferDoc[] {
  const random = prng(SEED + 4);
  // Its own sequence, so the other values stay as they were.
  const soldRandom = prng(SEED + 40);
  const now = ctx.now.getTime();
  const offers: OfferDoc[] = [];
  products.forEach((p, i) => {
    const e = CATALOG[i]!;
    const sellers = Object.keys(STORE_LEAVES).filter(
      (s) => STORE_LEAVES[s]!.includes(e.leaf) && random() < 0.6,
    );
    if (sellers.length === 0 || random() < 0.65) sellers.unshift("vendora");

    for (const store of sellers) {
      const markup = 0.94 + random() * 0.12;
      // One sale per store and product, on every variant it sells.
      const r = random();
      // Flash deals end within 24 hours (owner, 2026-12-29); the longer
      // sales join them on their last day.
      const saleHours =
        r < 0.2
          ? 2 + random() * 21
          : r < 0.25
            ? 24 + random() * 144
            : r < 0.3
              ? 168 + random() * 500
              : 0;
      const salePct = 0.05 + random() * 0.3;
      const startsAt = new Date(now - (1 + Math.floor(random() * 20)) * DAY);
      const createdAt = new Date(
        Math.min(
          now,
          p.createdAt.getTime() + (1 + Math.floor(random() * 10)) * DAY,
        ),
      );
      const isVendora = store === "vendora";
      const warranty = ELECTRONICS.has(e.leaf)
        ? isVendora || random() < 0.5
          ? 24
          : 12
        : 0;
      const shipsInDays = isVendora
        ? 1 + Math.floor(random() * 2)
        : 1 + Math.floor(random() * 5);
      const note =
        ELECTRONICS.has(e.leaf) && random() < 0.25
          ? NOTES[Math.floor(random() * NOTES.length)]
          : undefined;

      for (const v of variants.filter((v) => v.productId.equals(p._id))) {
        // Sellers stock most variants, never fewer than the first.
        if (v.sku.endsWith("-01") === false && random() < 0.15) continue;
        const price = nineNine(basePrice(e, v.attrs) * markup);
        const s = random();
        offers.push({
          _id: oid(`offer:${store}:${v._id.toHexString()}`),
          storeId: oid(`store:${store}`),
          productId: p._id,
          variantId: v._id,
          price,
          ...(saleHours > 0 && {
            salePrice: nineNine(price * (1 - salePct)),
            saleStartsAt: startsAt,
            saleEndsAt: new Date(now + saleHours * 60 * 60 * 1000),
            // Some sales have just started: nothing sold yet.
            saleSold: Math.max(0, Math.floor(soldRandom() * 110) - 15),
            saleRepeats: true,
          }),
          stock:
            s < 0.07
              ? 0
              : s < 0.17
                ? 1 + Math.floor(random() * 4)
                : 5 + Math.floor(random() * 116),
          reserved: 0,
          warranty: { months: warranty },
          shipsInDays,
          ...(note && { note }),
          status: random() < 0.04 ? "paused" : "active",
          createdAt,
          updatedAt: createdAt,
        });
      }
    }
  });
  return offers;
}

const dayOf = (t: number) => new Date(t).toISOString().slice(0, 10);

/** One point a week for 180 days plus today, per variant with an active
 * offer. Prices drift down toward today's lowest effective price, in stock
 * where there is any, as in the buy box. */
export function buildPriceHistory(
  ctx: SeedContext,
  offers: OfferDoc[],
): PricePointDoc[] {
  const random = prng(SEED + 5);
  const today = Date.parse(dayOf(ctx.now.getTime()));
  const current = new Map<
    string,
    {
      productId: Types.ObjectId;
      variantId: Types.ObjectId;
      min: number;
      inStock: boolean;
    }
  >();
  for (const o of offers) {
    if (o.status !== "active") continue;
    const key = o.variantId.toHexString();
    const price = effectivePrice(o, ctx.now);
    const seen = current.get(key);
    const inStock = o.stock > 0;
    if (
      !seen ||
      (inStock === seen.inStock ? price < seen.min : inStock && !seen.inStock)
    ) {
      current.set(key, {
        productId: o.productId,
        variantId: o.variantId,
        min: price,
        inStock,
      });
    }
  }
  const points: PricePointDoc[] = [];
  for (const { productId, variantId, min } of current.values()) {
    let drift = 1;
    for (let week = 0; week * 7 <= 180; week++) {
      if (week > 0 && random() < 0.3) {
        drift = Math.min(1.3, Math.max(0.92, drift * (0.97 + random() * 0.12)));
      }
      const t = today - week * 7 * DAY;
      const day = dayOf(t);
      points.push({
        _id: oid(`price:${variantId.toHexString()}:${day}`),
        variantId,
        productId,
        day,
        minPrice: week === 0 ? min : nineNine(min * drift),
        date: new Date(t),
      });
    }
  }
  return points;
}
