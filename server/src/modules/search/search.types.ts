import type { PublicBanner } from "../home/home.types.js";

/** PRD §3.23. */
export type SearchTermFields = {
  /** Normalized. */
  term: string;
  count: number;
  lastAt: Date;
};

/** `GET /search/suggest` (PRD §7.3), in one language. */
export type PublicSuggestions = {
  products: {
    id: string;
    slug: string;
    title: string;
    image: string | null;
    /** Cents; `null` when sold out. */
    price: number | null;
  }[];
  /** `parent` is the name of the category above, `null` at the top. */
  categories: { slug: string; name: string; parent: string | null }[];
  brands: { slug: string; name: string; productCount: number }[];
};

/** `GET /search/trending` (PRD §7.3): what an empty search box shows. */
export type PublicTrending = { terms: string[]; banner: PublicBanner | null };
