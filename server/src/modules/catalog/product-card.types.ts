import type { Types } from "mongoose";

/** What every product card shows (PRD §7.3, §14.5), in one language. */
export type PublicProductCard = {
  id: string;
  slug: string;
  title: string;
  image: string | null;
  brand: { slug: string; name: string } | null;
  /** Its leaf: only products of one can be compared (PRD §12.12). */
  category: { slug: string; name: string };
  rating: { avg: number; count: number };
  /** Colors with an offer in stock: the first 4, and how many more. */
  colors: { options: { label: string; hex: string }[]; more: number };
  /** The shown offer's price now, in cents; 0 when `stock` is 0. */
  price: number;
  /** Its price without the sale; `null` when it isn't on sale. */
  oldPrice: number | null;
  discountPct: number;
  stock: number;
};

/** A flash deal's card (PRD §12.11). */
export type PublicDealCard = PublicProductCard & {
  saleEndsAt: string;
  /** How much of the sale's stock is gone, 0–99. */
  soldPct: number;
};

/** The offer a card shows for its product. Without stock the price is 0: the
 * card hides it. */
export type CardOffer = {
  productId: Types.ObjectId;
  offerId?: Types.ObjectId;
  price: number;
  oldPrice: number | null;
  discountPct: number;
  stock: number;
};

/** A product's biggest running deal. */
export type DealOffer = CardOffer & {
  saleEndsAt: Date;
  soldPct: number;
  /** All its offers with a running deal. */
  offerIds: Types.ObjectId[];
};
