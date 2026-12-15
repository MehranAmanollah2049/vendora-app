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
    "apple-iphone-17-pro",
    t(
      "The new iPhone 17 Pro",
      "آیفون ۱۷ پرو جدید",
      "آيفون 17 برو الجديد",
      "ئایفۆن ١٧ پرۆی نوێ",
    ),
  ],
  [
    "home",
    "samsung-galaxy-s25-ultra",
    t(
      "Galaxy S25 Ultra deals",
      "تخفیف‌های گلکسی S25 اولترا",
      "عروض جالاكسي S25 ألترا",
      "داشکاندنی گەلاکسی S25 ئەڵترا",
    ),
  ],
  [
    "home",
    "nike-pegasus-41",
    t(
      "Run further with Pegasus 41",
      "با پگاسوس ۴۱ بیشتر بدوید",
      "اركض أبعد مع بيغاسوس 41",
      "لەگەڵ پێگاسۆس ٤١ زیاتر ڕابکە",
    ),
  ],
  [
    "home",
    "dyson-v15-detect-absolute-cordless-vacuum",
    t(
      "A cleaner home with Dyson",
      "خانه‌ای تمیزتر با دایسون",
      "منزل أنظف مع دايسون",
      "ماڵێکی پاکتر لەگەڵ دایسن",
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
