// Brands (PRD §3.4, §18.3): real brand names only, no logos. Each lists the
// categories where it appears in filters and menus; the first 16 are featured
// on the home page, in canvas order.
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
      "chargers-cables",
      "headphones",
      "wearables",
      "appliances",
    ],
  ],
  [
    "Nike",
    "نایکی",
    "نايكي",
    "نایکی",
    [
      "mens-clothing",
      "womens-clothing",
      "mens-shoes",
      "womens-shoes",
      "running",
      "exercise-fitness",
    ],
  ],
  ["Sony", "سونی", "سوني", "سۆنی", ["headphones", "cameras"]],
  [
    "Adidas",
    "آدیداس",
    "أديداس",
    "ئادیداس",
    [
      "mens-clothing",
      "womens-clothing",
      "mens-shoes",
      "womens-shoes",
      "running",
      "exercise-fitness",
    ],
  ],
  [
    "Levi's",
    "لیوایز",
    "ليفايز",
    "لیڤایز",
    ["mens-clothing", "womens-clothing"],
  ],
  ["LEGO", "لگو", "ليغو", "لێگۆ", ["building-toys"]],
  ["Canon", "کانن", "كانون", "کانۆن", ["cameras"]],
  ["JBL", "جی‌بی‌ال", "جي بي إل", "جەی بی ئێڵ", ["headphones"]],
  [
    "Google",
    "گوگل",
    "جوجل",
    "گووگڵ",
    ["cell-phones", "cases-covers", "wearables"],
  ],
  ["Dyson", "دایسون", "دايسون", "دایسن", ["appliances", "personal-care"]],
  [
    "Philips",
    "فیلیپس",
    "فيليبس",
    "فیلیپس",
    ["appliances", "lighting", "personal-care"],
  ],
  ["Bose", "بوز", "بوز", "بۆز", ["headphones"]],
  [
    "Puma",
    "پوما",
    "بوما",
    "پوما",
    [
      "mens-shoes",
      "womens-shoes",
      "running",
      "mens-clothing",
      "womens-clothing",
      "exercise-fitness",
    ],
  ],
  [
    "New Balance",
    "نیوبالانس",
    "نيو بالانس",
    "نیو باڵانس",
    ["mens-shoes", "womens-shoes", "running"],
  ],
  ["KitchenAid", "کیچن‌اید", "كيتشن إيد", "کیچن ئەید", ["appliances"]],
  ["Logitech", "لاجیتک", "لوجيتك", "لۆجیتێک", ["headphones", "laptops"]],
  [
    "Under Armour",
    "آندر آرمور",
    "أندر آرمور",
    "ئەندەر ئارمەر",
    ["mens-clothing", "womens-clothing", "exercise-fitness"],
  ],
  [
    "Columbia",
    "کلمبیا",
    "كولومبيا",
    "کۆڵۆمبیا",
    ["mens-clothing", "womens-clothing", "outdoor-recreation"],
  ],
  [
    "Uniqlo",
    "یونیکلو",
    "يونيكلو",
    "یونیکلۆ",
    ["mens-clothing", "womens-clothing"],
  ],
  ["Lenovo", "لنوو", "لينوفو", "لێنۆڤۆ", ["laptops"]],
  ["Dell", "دل", "ديل", "دێڵ", ["laptops"]],
  ["HP", "اچ‌پی", "إتش بي", "ئێچ پی", ["laptops"]],
  [
    "Asics",
    "اسیکس",
    "أسيكس",
    "ئەسیکس",
    ["mens-shoes", "womens-shoes", "running"],
  ],
  [
    "Skechers",
    "اسکچرز",
    "سكيتشرز",
    "سکێچەرز",
    ["mens-shoes", "womens-shoes", "running"],
  ],
  ["Vans", "ونس", "فانس", "ڤانس", ["mens-shoes", "womens-shoes"]],
  [
    "Ralph Lauren",
    "رالف لورن",
    "رالف لورين",
    "ڕاڵف لۆرێن",
    ["mens-clothing", "womens-clothing"],
  ],
  [
    "The North Face",
    "نورث فیس",
    "ذا نورث فيس",
    "نۆرس فەیس",
    ["mens-clothing", "womens-clothing", "outdoor-recreation"],
  ],
  ["Garmin", "گارمین", "غارمن", "گارمین", ["wearables", "outdoor-recreation"]],
  ["Fitbit", "فیت‌بیت", "فيتبيت", "فیتبیت", ["wearables"]],
  ["OnePlus", "وان‌پلاس", "ون بلس", "وەن پڵەس", ["cell-phones"]],
  [
    "Xiaomi",
    "شیائومی",
    "شاومي",
    "شاوومی",
    ["cell-phones", "headphones", "wearables", "chargers-cables"],
  ],
  ["Motorola", "موتورولا", "موتورولا", "مۆتۆرۆلا", ["cell-phones"]],
  ["Nothing", "ناتینگ", "ناثينج", "ناسینگ", ["cell-phones", "headphones"]],
  ["Anker", "انکر", "أنكر", "ئەنکەر", ["chargers-cables"]],
  ["Bosch", "بوش", "بوش", "بۆش", ["appliances"]],
  ["Ninja", "نینجا", "نينجا", "نینجا", ["appliances"]],
  ["Hasbro", "هاسبرو", "هاسبرو", "هاسبرۆ", ["puzzles", "baby-toddler-toys"]],
  ["Mattel", "متل", "ماتيل", "ماتێل", ["baby-toddler-toys", "building-toys"]],
  ["L'Oréal", "لورآل", "لوريال", "لۆریاڵ", ["skin-care", "personal-care"]],
  ["CeraVe", "سراوی", "سيرافي", "سێراڤی", ["skin-care"]],
  [
    "Neutrogena",
    "نوتروژینا",
    "نيوتروجينا",
    "نیوترۆجینا",
    ["skin-care", "natural-organic"],
  ],
  ["Penguin", "پنگوئن", "بنغوين", "پەنگوین", ["fiction", "non-fiction"]],
  [
    "HarperCollins",
    "هارپرکالینز",
    "هاربر كولينز",
    "هارپەر کۆلینز",
    ["fiction", "non-fiction"],
  ],
  // Added in 0G: brands whose own product photos the demo uses (§19.3 q3).
  ["Fujifilm", "فوجی‌فیلم", "فوجي فيلم", "فوجی فیلم", ["cameras"]],
  ["GoPro", "گوپرو", "جو برو", "گۆپرۆ", ["cameras"]],
  [
    "Patagonia",
    "پاتاگونیا",
    "باتاغونيا",
    "پاتاگۆنیا",
    ["mens-clothing", "womens-clothing", "outdoor-recreation"],
  ],
  [
    "Reebok",
    "ریباک",
    "ريبوك",
    "ریبۆک",
    [
      "mens-clothing",
      "womens-clothing",
      "mens-shoes",
      "womens-shoes",
      "exercise-fitness",
    ],
  ],
  [
    "simplehuman",
    "سیمپل‌هیومن",
    "سيمبل هيومن",
    "سیمپڵ هیومن",
    ["home-decor", "storage-organization"],
  ],
  ["Lodge", "لاج", "لودج", "لۆج", ["home-decor"]],
  ["Shark", "شارک", "شارك", "شارک", ["appliances"]],
  ["The Ordinary", "اوردینری", "ذا أورديناري", "ئۆردینەری", ["skin-care"]],
  ["Cetaphil", "ستافیل", "سيتافيل", "سێتافیل", ["skin-care", "personal-care"]],
  [
    "Burt's Bees",
    "برتز بیز",
    "بيرتس بيز",
    "بێرتس بیز",
    ["natural-organic", "personal-care"],
  ],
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
