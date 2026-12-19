// A small tree for tests: one department with a group, one with only leaves.
import type { Category, TopCategory } from "./types";

const leaf = (slug: string, name: string): Category => ({
  slug,
  name,
  shortName: name,
  icon: null,
  image: null,
  productCount: 3,
  children: [],
});

export const TREE: TopCategory[] = [
  {
    ...leaf("electronics", "Electronics"),
    maxDiscount: 35,
    brands: [{ slug: "apple", name: "Apple" }],
    children: [
      { ...leaf("phones", "Phones"), children: [leaf("cases", "Cases")] },
      {
        ...leaf("laptops", "Laptops"),
        image: "/api/v1/uploads/laptops.webp",
      },
    ],
  },
  {
    ...leaf("books", "Books"),
    maxDiscount: 0,
    brands: [],
    children: [leaf("fiction", "Fiction")],
  },
];
