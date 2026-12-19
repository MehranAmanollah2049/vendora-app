// Written from PRD §7.3, already in the page's language.
export type Suggestions = {
  products: {
    id: string;
    slug: string;
    title: string;
    image: string | null;
    /** Cents; `null` when sold out. */
    price: number | null;
  }[];
  /** `parent`: the category above, `null` at the top. */
  categories: { slug: string; name: string; parent: string | null }[];
  brands: { slug: string; name: string; productCount: number }[];
};

export type Trending = {
  terms: string[];
  banner: {
    id: string;
    title: string | null;
    image: string;
    link: string;
  } | null;
};
