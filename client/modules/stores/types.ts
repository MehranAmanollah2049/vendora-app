// Written from PRD §7.3, already in the page's language.
export type StoreCardData = {
  slug: string;
  name: string;
  /** Vendora itself. */
  isPlatform: boolean;
  logo: string | null;
  description: string | null;
  city: string;
  country: string;
  rating: { avg: number; count: number };
  salesCount: number;
  productCount: number;
  likes: number;
};
