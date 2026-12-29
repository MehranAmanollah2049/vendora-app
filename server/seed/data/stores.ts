// Stores (PRD §3.5): Vendora (the platform store) and 6 seller stores, each
// owned by one seller account. Cached rating/stats start empty; the products
// seed (0G) fills them.
import type { Types } from "mongoose";

import type { SeedContext } from "../context.js";
import { DAY, oid, prng, SEED, t, type L10n } from "../ids.js";
import { imageUrl } from "../images.js";

type ReturnDays = 0 | 7 | 14 | 30;

export type StoreDoc = {
  _id: Types.ObjectId;
  name: string;
  slug: string;
  /** Seller stores only; Vendora shows its own mark. */
  logo?: string;
  ownerId: Types.ObjectId | null;
  isPlatform: boolean;
  description: L10n;
  contact: { email: string; phone: string };
  /** `country` is ISO-2, `city` in English. */
  address: { country: string; city: string; line1: string };
  businessType: "individual" | "company";
  status: "active" | "suspended";
  rating: { avg: number; count: number };
  stats: {
    salesCount: number;
    productCount: number;
    shipsInDays: number;
    hasDeals: boolean;
  };
  likes: number;
  returnDays: ReturnDays;
  createdAt: Date;
  updatedAt: Date;
};

/** Seller stores with their owner's account (the first is mehranamanollah3040@gmail.com). */
export const SELLER_STORES = [
  {
    slug: "techhub",
    name: "TechHub",
    owner: ["Sam Carter", "mehranamanollah3040@gmail.com"],
    businessType: "company",
    city: ["AE", "Dubai", "Al Quoz Industrial Area 3"],
    phone: "+971 4 555 0101",
    description: t(
      "Phones, laptops and accessories from the brands you trust.",
      "گوشی، لپ‌تاپ و لوازم جانبی از برندهایی که به آن‌ها اعتماد دارید.",
      "هواتف وحواسيب محمولة وإكسسوارات من العلامات التي تثق بها.",
      "مۆبایل، لاپتۆپ و پێداویستی لە براندە متمانەپێکراوەکان.",
    ),
  },
  {
    slug: "gadget-corner",
    name: "Gadget Corner",
    owner: ["Lina Haddad", "seller2@example.com"],
    businessType: "individual",
    city: ["IQ", "Erbil", "Gulan Street 42"],
    phone: "+964 750 555 0102",
    description: t(
      "Headphones, cameras and smart gadgets, shipped fast.",
      "هدفون، دوربین و گجت‌های هوشمند با ارسال سریع.",
      "سماعات وكاميرات وأجهزة ذكية بشحن سريع.",
      "هێدفۆن، کامێرا و ئامێری زیرەک بە گەیاندنی خێرا.",
    ),
  },
  {
    slug: "urban-threads",
    name: "Urban Threads",
    owner: ["Omid Rahimi", "seller3@example.com"],
    businessType: "company",
    city: ["IR", "Tehran", "Valiasr Street 1180"],
    phone: "+98 21 5550 0103",
    description: t(
      "Everyday clothing for men and women.",
      "پوشاک روزمره برای آقایان و بانوان.",
      "ملابس يومية للرجال والنساء.",
      "جلوبەرگی ڕۆژانە بۆ پیاوان و ئافرەتان.",
    ),
  },
  {
    slug: "sole-society",
    name: "Sole Society",
    owner: ["Sara Ahmed", "seller4@example.com"],
    businessType: "individual",
    city: ["IQ", "Sulaymaniyah", "Salim Street 7"],
    phone: "+964 770 555 0104",
    description: t(
      "Running, walking and casual shoes in every size.",
      "کفش دویدن، پیاده‌روی و راحتی در همه سایزها.",
      "أحذية جري ومشي وأحذية كاجوال بجميع المقاسات.",
      "پێڵاوی ڕاکردن، پیاسە و ڕۆژانە بە هەموو قەبارەیەک.",
    ),
  },
  {
    slug: "home-nest",
    name: "Home Nest",
    owner: ["Daniel Brooks", "seller5@example.com"],
    businessType: "company",
    city: ["US", "Austin", "1200 Barton Springs Rd"],
    phone: "+1 512 555 0105",
    description: t(
      "Kitchen, décor and home essentials.",
      "لوازم آشپزخانه، دکور و ملزومات خانه.",
      "مستلزمات المطبخ والديكور والمنزل.",
      "کەلوپەلی چێشتخانە، ڕازاندنەوە و پێداویستی ماڵ.",
    ),
  },
  {
    slug: "golden-thread",
    name: "Golden Thread",
    owner: ["Rojin Karim", "seller6@example.com"],
    businessType: "individual",
    city: ["IQ", "Duhok", "Nawroz Street 15"],
    phone: "+964 751 555 0106",
    description: t(
      "Gold and silver jewelry, bags and accessories.",
      "جواهرات طلا و نقره، کیف و اکسسوری.",
      "مجوهرات ذهبية وفضية وحقائب وإكسسوارات.",
      "خشڵی زێڕ و زیو، جانتا و ئێکسسوار.",
    ),
  },
] as const;

/** Seed image name of a seller store's logo (`seed/images/store-<slug>.webp`). */
export const storeLogo = (slug: string) => `store-${slug}`;

const RETURN_DAYS: ReturnDays[] = [0, 7, 14, 30];

export function buildStores(ctx: SeedContext): StoreDoc[] {
  const random = prng(SEED + 2);
  const store = (
    s: Pick<StoreDoc, "name" | "slug" | "description" | "businessType"> & {
      ownerId: Types.ObjectId | null;
      city: readonly [string, string, string];
      phone: string;
      email: string;
      returnDays: ReturnDays;
      logo?: string;
    },
  ): StoreDoc => {
    const createdAt = new Date(
      ctx.now.getTime() - (200 + Math.floor(random() * 200)) * DAY,
    );
    return {
      _id: oid(`store:${s.slug}`),
      name: s.name,
      slug: s.slug,
      ...(s.logo && { logo: s.logo }),
      ownerId: s.ownerId,
      isPlatform: s.ownerId === null,
      description: s.description,
      contact: { email: s.email, phone: s.phone },
      address: { country: s.city[0], city: s.city[1], line1: s.city[2] },
      businessType: s.businessType,
      status: "active",
      rating: { avg: 0, count: 0 },
      stats: {
        salesCount: 0,
        productCount: 0,
        shipsInDays: 0,
        hasDeals: false,
      },
      likes: 0,
      returnDays: s.returnDays,
      createdAt,
      updatedAt: createdAt,
    };
  };

  return [
    store({
      slug: "vendora",
      name: "Vendora",
      ownerId: null,
      businessType: "company",
      city: ["AE", "Dubai", "Dubai Internet City, Building 4"],
      phone: "+971 4 555 0100",
      email: "store@vendora.example",
      returnDays: 30,
      description: t(
        "Official Vendora store: genuine products, fast shipping and 30-day returns.",
        "فروشگاه رسمی وندورا: کالای اصل، ارسال سریع و ۳۰ روز مهلت بازگشت.",
        "متجر فندورا الرسمي: منتجات أصلية وشحن سريع وإرجاع خلال 30 يومًا.",
        "فرۆشگای فەرمیی ڤێندۆرا: کاڵای ڕەسەن، گەیاندنی خێرا و ٣٠ ڕۆژ بۆ گەڕاندنەوە.",
      ),
    }),
    ...SELLER_STORES.map((s) =>
      store({
        ...s,
        logo: imageUrl(storeLogo(s.slug)),
        ownerId: oid(`user:${s.owner[1]}`),
        email: s.owner[1],
        // Mixed windows, including "No returns" (0).
        returnDays: RETURN_DAYS[Math.floor(random() * RETURN_DAYS.length)]!,
      }),
    ),
  ];
}
