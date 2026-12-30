// Brands (PRD §3.4, §18.3): real brands with their real logos (owner,
// 2026-12-30; one-color ink, `seed/images/brand-logo-<slug>.webp`). Each lists the
// categories where it appears in filters and menus; the first 16 are featured
// on the home page (§12.1).
import type { Types } from "mongoose";

import type { SeedContext } from "../context.js";
import { oid, t, type L10n } from "../ids.js";
import { imageUrl } from "../images.js";

export type BrandDoc = {
  _id: Types.ObjectId;
  name: L10n;
  slug: string;
  logo: string;
  description: L10n;
  categoryIds: Types.ObjectId[];
  isActive: boolean;
  featuredOrder?: number;
  createdAt: Date;
  updatedAt: Date;
};

const FEATURED = 16;

// [en, fa, ar, ckb, category slugs]
export const BRANDS: [string, string, string, string, string[]][] = [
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
      "laptop-accessories",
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
      "refrigerators",
      "washing-machines",
      "vacuums",
    ],
  ],
  ["Nike", "نایکی", "نايكي", "نایکی", ["mens-shoes", "womens-shoes"]],
  [
    "Puma",
    "پوما",
    "بوما",
    "پوما",
    ["mens-clothing", "womens-clothing", "mens-shoes", "womens-shoes"],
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
  ["Bosch", "بوش", "بوش", "بۆش", ["dishwashers"]],
  [
    "simplehuman",
    "سیمپل‌هیومن",
    "سيمبل هيومن",
    "سیمپڵ هیومن",
    ["bathroom", "storage-organization"],
  ],
  ["Stanley", "استنلی", "ستانلي", "ستانلی", ["drinkware"]],
  ["Olay", "اولی", "أولاي", "ئۆلەی", ["skin-care", "personal-care"]],
  ["Lodge", "لاج", "لودج", "لۆج", ["cookware"]],
  [
    "Mejuri",
    "مجوری",
    "ميجوري",
    "مێجووری",
    [
      "jewelry-rings",
      "jewelry-necklaces",
      "jewelry-earrings",
      "jewelry-bracelets",
    ],
  ],
  [
    "Allbirds",
    "آل‌بردز",
    "أولبيردز",
    "ئۆڵبێردز",
    ["mens-shoes", "womens-shoes"],
  ],
  ["Cotopaxi", "کوتوپاکسی", "كوتوباكسي", "کۆتۆپاکسی", ["bags-accessories"]],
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
  ["Ricoh", "ریکو", "ريكو", "ریکۆ", ["cameras"]],
  ["Satechi", "ساتچی", "ساتيشي", "ساتێچی", ["laptop-accessories"]],
  [
    "Native Union",
    "نیتیو یونیون",
    "نيتف يونيون",
    "نەیتیڤ یونیەن",
    ["laptop-accessories", "laptop-sleeves"],
  ],
];

/** The about line of each brand page (§12.13): [en, fa, ar, ckb]. */
const ABOUT: Record<string, [string, string, string, string]> = {
  apple: [
    "iPhone, MacBook, Apple Watch and AirPods, with the cases and chargers made for them.",
    "آیفون، مک‌بوک، اپل واچ و ایرپاد، با قاب‌ها و شارژرهای مخصوص خودشان.",
    "آيفون وماك بوك وساعة آبل وإيربودز، مع الجرابات والشواحن المصممة لها.",
    "ئایفۆن، ماکبووک، کاتژمێری ئەپڵ و ئێرپۆد، لەگەڵ قاپ و شەحنی تایبەت بە خۆیان.",
  ],
  samsung: [
    "Galaxy phones, watches and earbuds, plus TVs, laptops and home appliances.",
    "گوشی، ساعت و ایرباد گلکسی، به‌علاوه تلویزیون، لپ‌تاپ و لوازم خانگی.",
    "هواتف جالاكسي وساعاتها وسماعاتها، إضافة إلى التلفزيونات والحواسيب والأجهزة المنزلية.",
    "مۆبایل، کاتژمێر و ئێربەدی گالاکسی، لەگەڵ تەلەڤیزیۆن، لاپتۆپ و ئامێری ماڵ.",
  ],
  nike: [
    "Shoes for running, training and every day.",
    "کفش برای دویدن، تمرین و هر روز.",
    "أحذية للجري والتمرين وكل يوم.",
    "پێڵاو بۆ ڕاکردن، ڕاهێنان و هەموو ڕۆژێک.",
  ],
  puma: [
    "Sports shoes and clothing, for training and for the street.",
    "کفش و لباس ورزشی، برای تمرین و خیابان.",
    "أحذية وملابس رياضية، للتمرين وللشارع.",
    "پێڵاو و جلی وەرزشی، بۆ ڕاهێنان و سەر شەقام.",
  ],
  reebok: [
    "Training classics: shoes and gear for the gym and beyond.",
    "کلاسیک‌های تمرین: کفش و وسایل برای باشگاه و بیرون از آن.",
    "كلاسيكيات التمرين: أحذية ومعدات للنادي وخارجه.",
    "کلاسیکەکانی ڕاهێنان: پێڵاو و کەلوپەل بۆ هۆڵ و دەرەوەی.",
  ],
  xiaomi: [
    "Phones with big screens, big batteries and fair prices.",
    "گوشی‌هایی با صفحه بزرگ، باتری قوی و قیمت منصفانه.",
    "هواتف بشاشات كبيرة وبطاريات قوية وأسعار معقولة.",
    "مۆبایل بە شاشەی گەورە، پاتری بەهێز و نرخی گونجاو.",
  ],
  bose: [
    "Headphones known for comfort and quiet.",
    "هدفون‌هایی که به راحتی و سکوتشان معروف‌اند.",
    "سماعات معروفة بالراحة والهدوء.",
    "هێدفۆن کە بە ئاسوودەیی و بێدەنگی ناسراون.",
  ],
  panasonic: [
    "Lumix cameras for photos and video.",
    "دوربین‌های لومیکس برای عکس و فیلم.",
    "كاميرات لوميكس للصور والفيديو.",
    "کامێراکانی لومیکس بۆ وێنە و ڤیدیۆ.",
  ],
  philips: [
    "Lighting for every room of the house.",
    "روشنایی برای هر اتاق خانه.",
    "إضاءة لكل غرفة في المنزل.",
    "ڕووناکی بۆ هەموو ژوورێکی ماڵ.",
  ],
  bosch: [
    "Home appliances built to run quietly for years.",
    "لوازم خانگی که سال‌ها بی‌صدا کار می‌کنند.",
    "أجهزة منزلية تعمل بهدوء لسنوات.",
    "ئامێری ماڵ کە ساڵانێک بە بێدەنگی کار دەکەن.",
  ],
  simplehuman: [
    "Well-made tools for a tidy kitchen and bathroom.",
    "وسایل خوش‌ساخت برای آشپزخانه و حمام مرتب.",
    "أدوات متقنة لمطبخ وحمّام مرتبين.",
    "کەلوپەلی باش دروستکراو بۆ چێشتخانە و گەرماوێکی ڕێک.",
  ],
  stanley: [
    "Steel bottles and mugs that keep drinks hot or cold all day.",
    "بطری و ماگ استیل که نوشیدنی را تمام روز گرم یا سرد نگه می‌دارد.",
    "قوارير وأكواب فولاذية تحفظ المشروب ساخنًا أو باردًا طوال اليوم.",
    "بتڵ و کوپی ستیل کە خواردنەوە هەموو ڕۆژ بە گەرمی یان ساردی دەهێڵنەوە.",
  ],
  olay: [
    "Everyday care for face and body.",
    "مراقبت هرروزه از صورت و بدن.",
    "عناية يومية بالوجه والجسم.",
    "چاودێری ڕۆژانەی دەموچاو و لەش.",
  ],
  lodge: [
    "Cast iron cookware that lasts for generations.",
    "ظروف چدنی که نسل‌ها دوام می‌آورند.",
    "أواني من الحديد الزهر تدوم لأجيال.",
    "قاپی ئاسنی داڕێژراو کە بۆ چەندین نەوە دەمێنێتەوە.",
  ],
  allbirds: [
    "Light, comfortable shoes made from natural materials.",
    "کفش‌های سبک و راحت از مواد طبیعی.",
    "أحذية خفيفة ومريحة من مواد طبيعية.",
    "پێڵاوی سووک و ئاسوودە لە کەرەستەی سروشتی.",
  ],
  cotopaxi: [
    "Colorful backpacks and bags for the outdoors.",
    "کوله و کیف‌های رنگارنگ برای طبیعت‌گردی.",
    "حقائب ظهر ملوّنة للرحلات في الطبيعة.",
    "جانتای ڕەنگاوڕەنگ بۆ گەشتی سروشت.",
  ],
  "dr-bronners": [
    "Organic soaps and balms with short ingredient lists.",
    "صابون و بالم ارگانیک با ترکیبات ساده.",
    "صابون وبلسم عضوي بمكونات بسيطة.",
    "سابوون و مەڵهەمی ئۆرگانیک بە پێکهاتەی سادە.",
  ],
  herbivore: [
    "Plant-based skincare for face and body.",
    "مراقبت گیاهی برای پوست صورت و بدن.",
    "عناية نباتية ببشرة الوجه والجسم.",
    "چاودێری ڕووەکی بۆ پێستی دەموچاو و لەش.",
  ],
  mejuri: [
    "Fine jewelry in solid gold, gold vermeil and sterling silver.",
    "جواهرات ظریف از طلای خالص، روکش طلا و نقره استرلینگ.",
    "مجوهرات راقية من الذهب الخالص والفضة المطلية بالذهب والفضة الإسترليني.",
    "خشڵی ناسک لە زێڕی پەتی، زیوی زێڕئاو و زیوی ستێرلینگ.",
  ],
  satechi: [
    "Aluminum hubs, keyboards and mice made to match a Mac.",
    "هاب، کیبورد و ماوس آلومینیومی هم‌خوان با مک.",
    "موزّعات ولوحات مفاتيح وفأرات من الألومنيوم تناسب أجهزة ماك.",
    "هەب، کیبۆرد و ماوسی ئەلەمنیۆم کە لەگەڵ ماک دەگونجێن.",
  ],
  "native-union": [
    "Laptop stands, sleeves and cables for a tidy desk.",
    "پایه، کاور و کابل لپ‌تاپ برای میزی مرتب.",
    "حوامل وأغطية وكابلات للحاسوب المحمول لمكتب مرتب.",
    "پایە، بەرگ و کەیبڵی لاپتۆپ بۆ مێزێکی ڕێک.",
  ],
  ricoh: [
    "Compact cameras for the street and for travel.",
    "دوربین‌های جمع‌وجور برای خیابان و سفر.",
    "كاميرات صغيرة للشارع والسفر.",
    "کامێرای بچووک بۆ شەقام و گەشت.",
  ],
};

/** Seed image name of a brand's logo (`seed/images/brand-logo-<slug>.webp`).
 * A new name, not `brand-<slug>`: storage keeps a file under its name and
 * browsers cache it for a year, so a changed logo needs a new one. */
export const brandLogo = (slug: string) => `brand-logo-${slug}`;

export const slugOf = (name: string) =>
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
      logo: imageUrl(brandLogo(slug)),
      description: t(...ABOUT[slug]!),
      categoryIds: categories.map((c) => oid(`category:${c}`)),
      isActive: true,
      ...(i < FEATURED && { featuredOrder: i + 1 }),
      createdAt: ctx.now,
      updatedAt: ctx.now,
    };
  });
}
