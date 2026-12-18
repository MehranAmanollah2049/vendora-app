// Home hero slides and the search promo (PRD §3.23), each showing one
// product's transparent photo and linking to its page.
import type { Types } from "mongoose";

import type { SeedContext } from "../context.js";
import { oid, t, type L10n } from "../ids.js";
import type { ProductDoc } from "./products.js";

export type BannerDoc = {
  _id: Types.ObjectId;
  placement: "home" | "search";
  image: L10n;
  link: string;
  title: L10n;
  order: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
};

const BANNERS: ["home" | "search", string, L10n][] = [
  [
    "home",
    "apple-iphone-18-pro",
    t(
      "The new iPhone 18 Pro",
      "آیفون ۱۸ پرو جدید",
      "آيفون 18 برو الجديد",
      "ئایفۆن ١٨ پرۆی نوێ",
    ),
  ],
  [
    "home",
    "samsung-galaxy-s26-ultra",
    t(
      "Galaxy S26 Ultra deals",
      "تخفیف‌های گلکسی S26 اولترا",
      "عروض جالاكسي S26 ألترا",
      "داشکاندنی گەلاکسی S26 ئەڵترا",
    ),
  ],
  [
    "home",
    "nike-pegasus-42",
    t(
      "Run further with Pegasus 42",
      "با پگاسوس ۴۲ بیشتر بدوید",
      "اركض أبعد مع بيغاسوس 42",
      "لەگەڵ پێگاسۆس ٤٢ زیاتر ڕابکە",
    ),
  ],
  [
    "home",
    "samsung-bespoke-ai-jetbot-combo",
    t(
      "A cleaner home with Jetbot",
      "خانه‌ای تمیزتر با جت‌بات",
      "منزل أنظف مع جيت بوت",
      "ماڵێکی پاکتر لەگەڵ جێتبۆت",
    ),
  ],
  [
    "search",
    "apple-airpods-pro-3",
    t(
      "AirPods Pro 3 are here",
      "ایرپادز پرو ۳ رسید",
      "وصلت إيربودز برو 3",
      "ئێرپۆدز پرۆ ٣ گەیشت",
    ),
  ],
];

export function buildBanners(
  ctx: SeedContext,
  products: ProductDoc[],
): BannerDoc[] {
  return BANNERS.map(([placement, slug, title], i) => {
    const p = products.find((x) => x.slug === slug);
    if (!p) throw new Error(`seed: banner product ${slug} is missing`);
    return {
      _id: oid(`banner:${slug}`),
      placement,
      image: { en: p.images[0]!.url },
      link: `/p/${p._id.toHexString()}/${p.slug}`,
      title,
      order: i,
      isActive: true,
      createdAt: ctx.now,
      updatedAt: ctx.now,
    };
  });
}
