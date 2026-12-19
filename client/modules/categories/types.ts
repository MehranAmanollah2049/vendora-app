// Written from PRD §7.3, already in the page's language.
export type Category = {
  slug: string;
  name: string;
  /** One or two words, for rails and tiles. */
  shortName: string;
  icon: string | null;
  /** Its own photo, or its newest product's. */
  image: string | null;
  productCount: number;
  children: Category[];
};

export type TopCategory = Category & {
  /** Percent off in the biggest sale running now; 0 without one. */
  maxDiscount: number;
  /** Most products first, at most 8. */
  brands: { slug: string; name: string }[];
};
