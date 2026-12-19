/** What every store card shows (PRD §7.3, §12.10), in one language. */
export type PublicStoreCard = {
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
