// Products and variants (PRD §3.6, §3.7) from the catalog. Stats start empty;
// demo.ts fills them from the offers and reviews (§4.5).
import type { Types } from "mongoose";

import {
  isRtl,
  LOCALES,
  localizeDigits,
  type Locale,
} from "../../src/lib/locale.js";
import { searchTextOf } from "../../src/lib/search.js";
import type { SeedContext } from "../context.js";
import { DAY, oid, prng, SEED, type L10n } from "../ids.js";
import { imageUrl } from "../images.js";
import type { BrandDoc } from "./brands.js";
import { CATALOG, type CatalogEntry, type Spec } from "./catalog.js";
import type { AttributeDef, CategoryDoc } from "./categories.js";

/** Products with translated titles (all 4 locales), the best sellers. */
export const TRANSLATED = 50;

export type ProductStats = {
  ratingAvg: number;
  ratingCount: number;
  salesCount: number;
  sales30d: number;
  viewCount: number;
  minPrice: number | null;
  maxDiscountPct: number;
  inStock: boolean;
  sellerCount: number;
};

export type ProductDoc = {
  _id: Types.ObjectId;
  title: L10n;
  slug: string;
  categoryId: Types.ObjectId;
  brandId: Types.ObjectId;
  description: L10n;
  images: { url: string; alt: string }[];
  specs: Record<string, Spec>;
  variantAxes: string[];
  colors: [];
  status: "approved";
  createdBy: { userId: Types.ObjectId; storeId: null };
  stats: ProductStats;
  searchText: string;
  createdAt: Date;
  updatedAt: Date;
};

export type VariantDoc = {
  _id: Types.ObjectId;
  productId: Types.ObjectId;
  attrs: Record<string, string>;
  sku: string;
  createdAt: Date;
  updatedAt: Date;
};

export const slugOf = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f'\u2019]/g, "")
    .toLowerCase()
    .replace(/\+/g, " plus")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/**
 * File names (without .webp) of a product's two images, the cover first. The
 * double dash can't appear in a slug, so "AirPods Max" never takes the cover
 * of "AirPods Max 2".
 */
export const imageNames = (e: CatalogEntry) => [
  slugOf(e.title),
  `${slugOf(e.title)}--2`,
];

/** Every combination of the axis options, in the catalog's order. */
function combinations(axes: Record<string, string[]>) {
  return Object.entries(axes).reduce<Record<string, string>[]>(
    (acc, [key, values]) =>
      acc.flatMap((attrs) => values.map((v) => ({ ...attrs, [key]: v }))),
    [{}],
  );
}

const FORMAT_PRICE: Record<string, number> = {
  paperback: 1,
  hardcover: 1.6,
  e_book: 0.6,
  audiobook: 1.3,
};

/** The variant's list price in cents before any store's markup. */
export function basePrice(e: CatalogEntry, attrs: Record<string, string>) {
  let usd = e.price * (attrs.format ? FORMAT_PRICE[attrs.format]! : 1);
  for (const [axis, value] of Object.entries(attrs)) {
    const i = e.axes[axis]!.indexOf(value);
    if (axis === "storage") {
      usd += (e.leaf === "laptops" ? [0, 200, 400, 800] : [0, 100, 300, 500])[
        i
      ]!;
    }
    if (axis === "ram") usd += [0, 200, 600, 1000][i]!;
    if (axis === "cable_length") usd += i * 5;
    // TVs: the price follows the screen's area.
    if (axis === "display_size")
      usd *= (parseInt(value) / parseInt(e.axes[axis]![0]!)) ** 2;
  }
  return Math.round(usd) * 100;
}

/** The units that aren't written as in English, as the client words them. */
const UNITS: Record<Locale, Record<string, string>> = {
  en: {},
  fa: {
    mAh: "میلی‌آمپر",
    GB: "گیگابایت",
    TB: "ترابایت",
    m: "متر",
    in: "اینچ",
    W: "وات",
    Hz: "هرتز",
    h: "ساعت",
    MP: "مگاپیکسل",
    mm: "م‌م",
    L: "لیتر",
    ml: "م‌ل",
    kg: "کیلو",
    pages: "صفحه",
    pcs: "تکه",
  },
  ar: {
    mAh: "مللي أمبير",
    MP: "ميجابكسل",
    GB: "جيجابايت",
    TB: "تيرابايت",
    m: "متر",
    in: "بوصة",
    W: "واط",
    Hz: "هرتز",
    h: "ساعة",
    mm: "مم",
    L: "لتر",
    ml: "مل",
    kg: "كغ",
    pages: "صفحة",
    pcs: "قطعة",
  },
  ckb: {
    mAh: "ملی ئەمپێر",
    MP: "مێگاپیکسڵ",
    GB: "گێگابایت",
    TB: "تێرابایت",
    m: "مەتر",
    in: "ئینچ",
    W: "وات",
    Hz: "هێرتز",
    h: "کاتژمێر",
    mm: "ملم",
    L: "لیتر",
    ml: "مل",
    kg: "کگم",
    pages: "لاپەڕە",
    pcs: "پارچە",
  },
};
const YES_NO: Record<Locale, [string, string]> = {
  en: ["Yes", "No"],
  fa: ["دارد", "ندارد"],
  ar: ["نعم", "لا"],
  ckb: ["بەڵێ", "نەخێر"],
};

function specText(def: AttributeDef, value: Spec, l: Locale): string {
  if (typeof value === "boolean") return YES_NO[l][value ? 0 : 1];
  if (typeof value === "number") {
    const unit = def.unit ?? "";
    const number = isRtl(l) ? String(value).replace(".", "٫") : value;
    return localizeDigits(`${number} ${UNITS[l][unit] ?? unit}`.trim(), l);
  }
  const label = (v: string) => {
    const text = def.options?.find((o) => o.value === v)?.label;
    // "256 GB": only its unit is a word.
    const words = (text?.[l] ?? text?.en ?? v).replace(
      /^([\d.]+ )(\S+)$/,
      (all, number: string, unit: string) =>
        UNITS[l][unit] ? number + UNITS[l][unit] : all,
    );
    return localizeDigits(words, l);
  };
  return [value]
    .flat()
    .map(label)
    .join(isRtl(l) ? "، " : ", ");
}

/** The first line of a description. */
function introOf(e: CatalogEntry, publisher: L10n, l: Locale): string {
  const by = publisher[l] ?? publisher.en;
  return e.author
    ? {
        en: `${e.title} by ${e.author}, published by ${by}.`,
        fa: `کتاب ${e.title} نوشتهٔ ${e.author}، از انتشارات ${by}.`,
        ar: `كتاب ${e.title} للكاتب ${e.author}، من نشر ${by}.`,
        ckb: `کتێبی ${e.title} لە نووسینی ${e.author}، بڵاوکراوەی ${by}.`,
      }[l]
    : {
        en: `${e.title}: brand new, with everything that comes in the box.`,
        fa: `محصول ${e.title}، کاملاً نو و با همهٔ وسایل داخل جعبه.`,
        ar: `منتج ${e.title}، جديد تماماً مع كل محتويات العلبة.`,
        ckb: `بەرهەمی ${e.title}، بە تەواوی نوێ و لەگەڵ هەموو شتەکانی ناو قوتووەکە.`,
      }[l];
}

/** The model part of a title: "Apple iPhone 17" → "iPhone 17". */
const modelOf = (title: string, brand: string) =>
  title.startsWith(`${brand} `) ? title.slice(brand.length + 1) : title;

export function buildProducts(
  ctx: SeedContext,
  categories: CategoryDoc[],
  brands: BrandDoc[],
) {
  const random = prng(SEED + 3);
  const bySlug = new Map(categories.map((c) => [c.slug, c]));
  const byId = new Map(categories.map((c) => [c._id.toHexString(), c]));
  const brandOf = new Map(brands.map((b) => [b.slug, b]));
  const rankInLeaf = new Map<string, number>();

  const products: ProductDoc[] = [];
  const variants: VariantDoc[] = [];
  for (const e of CATALOG) {
    const leaf = bySlug.get(e.leaf)!;
    const brand = brandOf.get(e.brand)!;
    const path = [
      ...leaf.ancestors.map((a) => byId.get(a.toHexString())!),
      leaf,
    ];
    const attrs = path.flatMap((c) => c.attributes);
    const slug = slugOf(e.title);
    const _id = oid(`product:${slug}`);
    const createdAt = new Date(
      ctx.now.getTime() - (20 + Math.floor(random() * 380)) * DAY,
    );
    // Listed first in its leaf = more popular; the order drives sales.
    const rank = rankInLeaf.get(e.leaf) ?? 0;
    rankInLeaf.set(e.leaf, rank + 1);
    const salesCount = Math.round((2400 / (rank + 1)) * (0.6 + random() * 0.8));

    const describe = (l: Locale) => {
      const lines = Object.entries(e.specs).map(([key, value]) => {
        const def = attrs.find((a) => a.key === key)!;
        return `- **${def.name[l] ?? def.name.en}:** ${specText(def, value, l)}`;
      });
      return [introOf(e, brand.name, l), "", ...lines].join("\n");
    };

    products.push({
      _id,
      title: { en: e.title },
      slug,
      categoryId: leaf._id,
      brandId: brand._id,
      description: Object.fromEntries(
        LOCALES.map((l) => [l, describe(l)]),
      ) as L10n,
      images: imageNames(e).map((n) => ({ url: imageUrl(n), alt: e.title })),
      specs: e.specs,
      variantAxes: Object.keys(e.axes),
      colors: [],
      status: "approved",
      createdBy: { userId: oid("user:admin"), storeId: null },
      stats: {
        ratingAvg: 0,
        ratingCount: 0,
        // shortcut: sales are made up until orders are seeded (12A), which recomputes them.
        salesCount,
        sales30d: Math.round(salesCount * (0.05 + random() * 0.15)),
        viewCount: Math.round(salesCount * (8 + random() * 12)),
        minPrice: null,
        maxDiscountPct: 0,
        inStock: false,
        sellerCount: 0,
      },
      searchText: "",
      createdAt,
      updatedAt: createdAt,
    });
    combinations(e.axes).forEach((a, i) => {
      variants.push({
        _id: oid(`variant:${slug}:${JSON.stringify(a)}`),
        productId: _id,
        attrs: a,
        sku: `VD-${_id.toHexString().slice(-6).toUpperCase()}-${String(i + 1).padStart(2, "0")}`,
        createdAt,
        updatedAt: createdAt,
      });
    });
  }

  // The best sellers get their titles in all 4 locales, built from the leaf
  // category's name and the brand's: "گوشی موبایل اپل مدل iPhone 17".
  const top = [...products]
    .sort((a, b) => b.stats.salesCount - a.stats.salesCount)
    .slice(0, TRANSLATED);
  for (const p of top) {
    const leaf = byId.get(p.categoryId.toHexString())!;
    const brand = brands.find((b) => b._id.equals(p.brandId))!;
    const model = modelOf(p.title.en, brand.name.en);
    const withBrand = model !== p.title.en;
    const name = (l: "fa" | "ar" | "ckb", word: string) =>
      [leaf.name[l], withBrand && brand.name[l], withBrand && word, model]
        .filter(Boolean)
        .join(" ");
    p.title = {
      en: p.title.en,
      fa: name("fa", "مدل"),
      ar: name("ar", "موديل"),
      ckb: name("ckb", "مۆدێلی"),
    };
  }

  for (const p of products) {
    const leaf = byId.get(p.categoryId.toHexString())!;
    const brand = brands.find((b) => b._id.equals(p.brandId))!;
    const cats = [
      ...leaf.ancestors.map((a) => byId.get(a.toHexString())!),
      leaf,
    ];
    p.searchText = searchTextOf(
      [
        p.title,
        brand.name,
        ...cats.flatMap((c) => [c.name, c.shortName ?? {}]),
      ].flatMap((text) => Object.values(text)),
    );
  }
  return { products, variants };
}
