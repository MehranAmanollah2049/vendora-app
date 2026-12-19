import type { Types } from "mongoose";

/** What every product card shows (PRD §7.3, §14.5), in one language. */
export type PublicProductCard = {
  id: string;
  slug: string;
  title: string;
  image: string | null;
  brand: { slug: string; name: string } | null;
  rating: { avg: number; count: number };
  /** Colors with an offer in stock: the first 4, and how many more. */
  colors: { options: { label: string; hex: string }[]; more: number };
  /** The shown offer's price now, in cents. */
  price: number;
  /** Its price without the sale; `null` when it isn't on sale. */
  oldPrice: number | null;
  discountPct: number;
  stock: number;
};

/** The offer a card shows for its product. */
export type CardOffer = {
  productId: Types.ObjectId;
  price: number;
  oldPrice: number | null;
  discountPct: number;
  stock: number;
};
