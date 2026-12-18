// Brands (PRD §3.4, §18.3): real brand names only, no logos. Each lists the
// categories where it appears in filters and menus; the first 16 are featured
// on the home page (§12.1).
import type { Types } from "mongoose";

import type { SeedContext } from "../context.js";
import { oid, t, type L10n } from "../ids.js";

export type BrandDoc = {
  _id: Types.ObjectId;
  name: L10n;
  slug: string;
  categoryIds: Types.ObjectId[];
  isActive: boolean;
  featuredOrder?: number;
  createdAt: Date;
  updatedAt: Date;
};

const FEATURED = 16;

// [en, fa, ar, ckb, category slugs]
const BRANDS: [string, string, string, string, string[]][] = [
  [
    "Apple",
    "اپل",
    "آبل",
    "ئەپڵ",
    [
      "cell-phones",
      "cases-covers",
      "chargers-cables",
      "laptops",
      "headphones",
      "wearables",
    ],
  ],
  [
    "Samsung",
    "سامسونگ",
    "سامسونج",
    "سامسۆنگ",
    [
      "cell-phones",
      "cases-covers",
      "laptops",
      "tvs",
      "headphones",
      "wearables",
      "appliances",
    ],
  ],
  ["Nike", "نایکی", "نايكي", "نایکی", ["mens-shoes", "womens-shoes"]],
  [
    "Puma",
    "پوما",
    "بوما",
    "پوما",
    [
      "mens-clothing",
      "womens-clothing",
      "mens-shoes",
      "womens-shoes",
      "exercise-fitness",
      "running",
    ],
  ],
  [
    "Reebok",
    "ریباک",
    "ريبوك",
    "ریبۆک",
    ["mens-shoes", "womens-shoes", "wearables"],
  ],
  ["Xiaomi", "شیائومی", "شاومي", "شاوومی", ["cell-phones"]],
  ["Bose", "بوز", "بوز", "بۆز", ["headphones"]],
  ["Panasonic", "پاناسونیک", "باناسونيك", "پاناسۆنیک", ["cameras"]],
  ["Philips", "فیلیپس", "فيليبس", "فیلیپس", ["lighting"]],
  ["Bosch", "بوش", "بوش", "بۆش", ["appliances"]],
  [
    "simplehuman",
    "سیمپل‌هیومن",
    "سيمبل هيومن",
    "سیمپڵ هیومن",
    ["home-decor", "storage-organization"],
  ],
  [
    "Stanley",
    "استنلی",
    "ستانلي",
    "ستانلی",
    ["home-decor", "exercise-fitness", "running", "outdoor-recreation"],
  ],
  ["Olay", "اولی", "أولاي", "ئۆلەی", ["skin-care", "personal-care"]],
  ["Lodge", "لاج", "لودج", "لۆج", ["home-decor"]],
  [
    "Mattel",
    "متل",
    "ماتيل",
    "ماتێل",
    ["building-toys", "puzzles", "baby-toddler-toys"],
  ],
  [
    "Allbirds",
    "آل‌بردز",
    "أولبيردز",
    "ئۆڵبێردز",
    ["mens-shoes", "womens-shoes"],
  ],
  ["Cotopaxi", "کوتوپاکسی", "كوتوباكسي", "کۆتۆپاکسی", ["outdoor-recreation"]],
  ["Manduka", "ماندوکا", "ماندوكا", "ماندووکا", ["exercise-fitness"]],
  [
    "Dr. Bronner's",
    "دکتر برونرز",
    "دكتور برونرز",
    "دکتۆر برۆنەرز",
    ["natural-organic", "personal-care"],
  ],
  [
    "Herbivore",
    "هربیوور",
    "هيربيفور",
    "هێربیڤۆر",
    ["skin-care", "natural-organic", "personal-care"],
  ],
  ["Penguin", "پنگوئن", "بنغوين", "پەنگوین", ["fiction", "non-fiction"]],
  ["Ricoh", "ریکو", "ريكو", "ریکۆ", ["cameras"]],
];

const slugOf = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[̀-ͯ']/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export function buildBrands(ctx: SeedContext): BrandDoc[] {
  return BRANDS.map(([en, fa, ar, ckb, categories], i) => {
    const slug = slugOf(en);
    return {
      _id: oid(`brand:${slug}`),
      name: t(en, fa, ar, ckb),
      slug,
      categoryIds: categories.map((c) => oid(`category:${c}`)),
      isActive: true,
      ...(i < FEATURED && { featuredOrder: i + 1 }),
      createdAt: ctx.now,
      updatedAt: ctx.now,
    };
  });
}
