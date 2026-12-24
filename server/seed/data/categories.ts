// Category tree (PRD §3.3, §4.17, §18.3): the 8 top categories the owner
// picked (2026-12-24), in the canvas board `MobileCategories`' style, with
// attributes defined at the level that owns them and inherited below.
import type { Types } from "mongoose";

import type { SeedContext } from "../context.js";
import { oid, t, type L10n } from "../ids.js";

type AttributeType =
  "text" | "number" | "select" | "multiselect" | "boolean" | "color";

export type AttributeOption = { value: string; label: L10n; hex?: string };

export type AttributeDef = {
  key: string;
  name: L10n;
  group: L10n;
  type: AttributeType;
  unit?: string;
  min?: number;
  max?: number;
  options?: AttributeOption[];
  isRequired: boolean;
  isFilterable: boolean;
  isVariant: boolean;
  isIdentity: boolean;
  better: "higher" | "lower" | null;
};

export type CategoryDoc = {
  _id: Types.ObjectId;
  name: L10n;
  shortName?: L10n;
  slug: string;
  parentId: Types.ObjectId | null;
  ancestors: Types.ObjectId[];
  icon: string;
  /** A transparent product photo for tiles (§14.8); set by demo.ts. */
  image?: string;
  attributes: AttributeDef[];
  order: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
};

/** fa, ar, ckb for every English word the tree uses. */
const WORDS: Record<string, [string, string, string]> = {
  // Spec groups
  General: ["عمومی", "عام", "گشتی"],
  Display: ["نمایشگر", "الشاشة", "شاشە"],
  Performance: ["عملکرد", "الأداء", "کارایی"],
  Battery: ["باتری", "البطارية", "پاتری"],
  Connectivity: ["اتصال", "الاتصال", "پەیوەندی"],
  Design: ["طراحی", "التصميم", "دیزاین"],
  "Size & fit": ["سایز و فرم", "المقاس والقصّة", "قەبارە و فۆرم"],
  Features: ["ویژگی‌ها", "الميزات", "تایبەتمەندییەکان"],
  Camera: ["دوربین", "الكاميرا", "کامێرا"],
  Details: ["جزئیات", "التفاصيل", "وردەکاری"],
  // Attribute names
  Color: ["رنگ", "اللون", "ڕەنگ"],
  Storage: ["حافظه داخلی", "سعة التخزين", "بیرگە"],
  RAM: ["رم", "الذاكرة العشوائية", "ڕام"],
  "Screen size": ["اندازه صفحه", "حجم الشاشة", "قەبارەی شاشە"],
  "Operating system": ["سیستم‌عامل", "نظام التشغيل", "سیستەمی کارپێکردن"],
  "5G": ["5G", "5G", "5G"],
  "Fits phone": ["مناسب برای گوشی", "متوافق مع الهاتف", "گونجاو بۆ مۆبایل"],
  Material: ["جنس", "الخامة", "کەرەستە"],
  MagSafe: ["مگ‌سیف", "MagSafe", "MagSafe"],
  Connector: ["نوع کانکتور", "نوع الموصل", "جۆری گەیەنەر"],
  Power: ["توان", "القدرة", "توانا"],
  "Cable length": ["طول کابل", "طول الكابل", "درێژی کەیبڵ"],
  Processor: ["پردازنده", "المعالج", "پرۆسێسەر"],
  Touchscreen: ["صفحه لمسی", "شاشة لمس", "شاشەی دەستلێدان"],
  Type: ["نوع", "النوع", "جۆر"],
  "Noise cancelling": ["حذف نویز", "إلغاء الضوضاء", "لابردنی دەنگەدەنگ"],
  "Battery life": ["عمر باتری", "عمر البطارية", "تەمەنی پاتری"],
  "Camera type": ["نوع دوربین", "نوع الكاميرا", "جۆری کامێرا"],
  "Display type": ["نوع نمایشگر", "نوع الشاشة", "جۆری شاشە"],
  "Refresh rate": ["نرخ نوسازی", "معدل التحديث", "ڕێژەی نوێکردنەوە"],
  Resolution: ["رزولوشن", "الدقة", "ڕەزەلوشن"],
  "Sensor size": ["اندازه سنسور", "حجم المستشعر", "قەبارەی هەستەوەر"],
  "Case size": ["اندازه بدنه", "حجم الهيكل", "قەبارەی قاپ"],
  "Works with": ["سازگار با", "يعمل مع", "گونجاو لەگەڵ"],
  GPS: ["جی‌پی‌اس", "GPS", "GPS"],
  Waterproof: ["ضدآب", "مقاوم للماء", "دژە ئاو"],
  Size: ["سایز", "المقاس", "قەبارە"],
  Fit: ["فرم", "القصّة", "فۆرم"],
  "Shoe size (US)": [
    "سایز کفش (آمریکا)",
    "مقاس الحذاء (أمريكي)",
    "قەبارەی پێڵاو (ئەمریکی)",
  ],
  Width: ["پهنا", "العرض", "پانی"],
  "Shoe type": ["نوع کفش", "نوع الحذاء", "جۆری پێڵاو"],
  "Heel height": ["ارتفاع پاشنه", "ارتفاع الكعب", "بەرزی پاژنە"],
  Room: ["فضا", "الغرفة", "ژوور"],
  Capacity: ["ظرفیت", "السعة", "توانای گرتن"],
  "Dishwasher safe": [
    "قابل شستشو در ماشین ظرفشویی",
    "آمن لغسالة الصحون",
    "گونجاو بۆ ئامێری قاپشۆر",
  ],
  "Skin type": ["نوع پوست", "نوع البشرة", "جۆری پێست"],
  Form: ["فرم محصول", "الشكل", "شێوە"],
  Volume: ["حجم", "الحجم", "بارستایی"],
  "Fragrance-free": ["بدون عطر", "خالٍ من العطور", "بێ بۆن"],
  "Cruelty-free": [
    "بدون آزمایش حیوانی",
    "خالٍ من القسوة",
    "بێ تاقیکردنەوە لەسەر ئاژەڵ",
  ],
  Sport: ["رشته ورزشی", "الرياضة", "وەرزش"],
  Weight: ["وزن", "الوزن", "کێش"],
  Age: ["سن", "العمر", "تەمەن"],
  "Toy type": ["نوع اسباب‌بازی", "نوع اللعبة", "جۆری یاری"],
  Pieces: ["تعداد قطعات", "عدد القطع", "ژمارەی پارچەکان"],
  "No batteries needed": [
    "بدون نیاز به باتری",
    "لا يحتاج بطاريات",
    "پێویستی بە پاتری نییە",
  ],
  Format: ["قالب", "الصيغة", "فۆرمات"],
  Language: ["زبان", "اللغة", "زمان"],
  Genre: ["ژانر", "النوع الأدبي", "ژانر"],
  Pages: ["تعداد صفحات", "عدد الصفحات", "ژمارەی لاپەڕەکان"],
  // Option labels
  Black: ["مشکی", "أسود", "ڕەش"],
  White: ["سفید", "أبيض", "سپی"],
  Blue: ["آبی", "أزرق", "شین"],
  Green: ["سبز", "أخضر", "سەوز"],
  Pink: ["صورتی", "وردي", "پەمەیی"],
  Titanium: ["تیتانیوم", "تيتانيوم", "تیتانیۆم"],
  Silver: ["نقره‌ای", "فضي", "زیوی"],
  "Space Gray": ["خاکستری فضایی", "رمادي فلكي", "خۆڵەمێشی ئاسمانی"],
  Gold: ["طلایی", "ذهبي", "زێڕین"],
  Gray: ["خاکستری", "رمادي", "خۆڵەمێشی"],
  Navy: ["سرمه‌ای", "كحلي", "شینی تۆخ"],
  Red: ["قرمز", "أحمر", "سوور"],
  Beige: ["بژ", "بيج", "بێژ"],
  Purple: ["بنفش", "بنفسجي", "مۆر"],
  Orange: ["نارنجی", "برتقالي", "پرتەقاڵی"],
  Brown: ["قهوه‌ای", "بني", "قاوەیی"],
  "Fits laptop": ["مناسب برای لپ‌تاپ", "متوافق مع الحاسوب", "گونجاو بۆ لاپتۆپ"],
  "Ring size": ["سایز انگشتر", "مقاس الخاتم", "قەبارەی ئەنگوستیلە"],
  Mouse: ["ماوس", "فأرة", "ماوس"],
  Keyboard: ["کیبورد", "لوحة مفاتيح", "کیبۆرد"],
  Trackpad: ["ترک‌پد", "لوحة لمس", "تراکپاد"],
  Hub: ["هاب", "موزّع", "هەب"],
  Stand: ["پایه", "حامل", "پایە"],
  "Wool felt": ["نمد پشمی", "لباد صوف", "لبادی خوری"],
  "Solid gold": ["طلای خالص", "ذهب خالص", "زێڕی پەتی"],
  "Gold vermeil": ["روکش طلا", "فضة مطلية بالذهب", "زیوی زێڕئاو"],
  "Sterling silver": ["نقره استرلینگ", "فضة إسترليني", "زیوی ستێرلینگ"],
  Android: ["اندروید", "أندرويد", "ئەندرۆید"],
  Silicone: ["سیلیکون", "سيليكون", "سیلیکۆن"],
  "Clear TPU": ["TPU شفاف", "TPU شفاف", "TPU ی ڕوون"],
  Leather: ["چرم", "جلد", "چەرم"],
  "Aramid fiber": ["الیاف آرامید", "ألياف الأراميد", "ڕیشاڵی ئارامید"],
  "Wireless (Qi2)": ["بی‌سیم (Qi2)", "لاسلكي (Qi2)", "بێتەل (Qi2)"],
  "Over-ear": ["روگوشی", "فوق الأذن", "سەرگوێ"],
  "On-ear": ["روی گوش", "على الأذن", "لەسەر گوێ"],
  "In-ear": ["توگوشی", "داخل الأذن", "ناو گوێ"],
  Earbuds: ["ایرباد", "سماعات أذن", "ئێربەد"],
  Bluetooth: ["بلوتوث", "بلوتوث", "بلووتووس"],
  Wired: ["باسیم", "سلكي", "وایەردار"],
  Mirrorless: ["بدون آینه", "بدون مرآة", "بێ ئاوێنە"],
  Compact: ["کامپکت", "مدمجة", "بچووک"],
  Action: ["اکشن", "أكشن", "ئاکشن"],
  "Full frame": ["فول‌فریم", "إطار كامل", "فوڵ فرەیم"],
  "1-inch": ["۱ اینچ", "1 بوصة", "١ ئینج"],
  Smartwatch: ["ساعت هوشمند", "ساعة ذكية", "کاتژمێری زیرەک"],
  "Fitness tracker": ["مچ‌بند هوشمند", "متتبع اللياقة", "بازنەی وەرزشی"],
  iPhone: ["آیفون", "آيفون", "ئایفۆن"],
  Slim: ["اسلیم", "ضيّق", "تەسک"],
  Regular: ["معمولی", "عادي", "ئاسایی"],
  Relaxed: ["گشاد", "واسع", "فراوان"],
  Oversized: ["اورسایز", "أوفر سايز", "ئۆڤەرسایز"],
  Cotton: ["نخی", "قطن", "لۆکە"],
  Polyester: ["پلی‌استر", "بوليستر", "پۆلیستەر"],
  Denim: ["جین", "دنيم", "جینز"],
  Linen: ["کتان", "كتان", "کەتان"],
  "Wool blend": ["مخلوط پشم", "مزيج صوف", "تێکەڵەی خوری"],
  Narrow: ["باریک", "ضيّق", "تەسک"],
  Wide: ["پهن", "عريض", "پان"],
  Running: ["دویدن", "الجري", "ڕاکردن"],
  Casual: ["راحتی", "كاجوال", "ڕۆژانە"],
  Walking: ["پیاده‌روی", "المشي", "پیاسە"],
  Training: ["تمرینی", "التدريب", "ڕاهێنان"],
  Basketball: ["بسکتبال", "كرة السلة", "باسکە"],
  Flat: ["تخت", "مسطح", "تەخت"],
  Low: ["کوتاه", "منخفض", "نزم"],
  Mid: ["متوسط", "متوسط", "مامناوەند"],
  High: ["بلند", "عالٍ", "بەرز"],
  Kitchen: ["آشپزخانه", "المطبخ", "چێشتخانە"],
  "Living room": ["اتاق نشیمن", "غرفة المعيشة", "ژووری دانیشتن"],
  Bedroom: ["اتاق خواب", "غرفة النوم", "ژووری نووستن"],
  Bathroom: ["حمام", "الحمام", "گەرماو"],
  "Stainless steel": ["استیل ضدزنگ", "فولاذ مقاوم للصدأ", "پۆڵای ژەنگنەگر"],
  Wood: ["چوب", "خشب", "دار"],
  Ceramic: ["سرامیک", "سيراميك", "سیرامیک"],
  Glass: ["شیشه", "زجاج", "شووشە"],
  "All skin types": [
    "همه انواع پوست",
    "جميع أنواع البشرة",
    "هەموو جۆرە پێستێک",
  ],
  Dry: ["خشک", "جافة", "وشک"],
  Oily: ["چرب", "دهنية", "چەور"],
  Combination: ["مختلط", "مختلطة", "تێکەڵ"],
  Sensitive: ["حساس", "حساسة", "هەستیار"],
  Cream: ["کرم", "كريم", "کرێم"],
  Gel: ["ژل", "جل", "جێڵ"],
  Serum: ["سرم", "سيروم", "سیرەم"],
  Oil: ["روغن", "زيت", "ڕۆن"],
  Lotion: ["لوسیون", "لوشن", "لۆشن"],
  Spray: ["اسپری", "بخاخ", "سپرەی"],
  Fitness: ["بدنسازی", "اللياقة", "لەشجوانی"],
  Hiking: ["کوهنوردی", "التنزه", "شاخەوانی"],
  Cycling: ["دوچرخه‌سواری", "ركوب الدراجات", "پاسکیلسواری"],
  Yoga: ["یوگا", "يوغا", "یۆگا"],
  "Building sets": ["ست‌های ساختنی", "مجموعات بناء", "سێتی دروستکردن"],
  "Board games": ["بازی رومیزی", "ألعاب لوحية", "یاری سەرمێز"],
  Puzzles: ["پازل", "ألغاز", "پەزڵ"],
  Dolls: ["عروسک", "دمى", "بووکەڵە"],
  "Remote control": ["کنترلی", "تحكم عن بعد", "کۆنترۆڵی دوور"],
  Hardcover: ["جلد سخت", "غلاف مقوى", "بەرگی ڕەق"],
  Paperback: ["جلد نرم", "غلاف ورقي", "بەرگی نەرم"],
  "E-book": ["کتاب الکترونیکی", "كتاب إلكتروني", "کتێبی ئەلیکترۆنی"],
  Audiobook: ["کتاب صوتی", "كتاب صوتي", "کتێبی دەنگی"],
  English: ["انگلیسی", "الإنجليزية", "ئینگلیزی"],
  Persian: ["فارسی", "الفارسية", "فارسی"],
  Arabic: ["عربی", "العربية", "عەرەبی"],
  Kurdish: ["کردی", "الكردية", "کوردی"],
  Fiction: ["داستانی", "روايات", "چیرۆک"],
  "Non-fiction": ["غیرداستانی", "كتب غير روائية", "ناچیرۆک"],
  "Children's": ["کودک", "أطفال", "منداڵان"],
  Science: ["علمی", "علوم", "زانست"],
  Business: ["کسب‌وکار", "أعمال", "بازرگانی"],
};

/** A word in all 4 locales; names and groups must be in WORDS. */
function word(en: string): L10n {
  const tr = WORDS[en];
  if (!tr) throw new Error(`seed: no translations for "${en}"`);
  return t(en, ...tr);
}

/** Option labels that are words get translations; "256 GB", "XL", "9.5"
 * read the same everywhere and stay English (readers fall back to en). */
const label = (en: string): L10n => (WORDS[en] ? word(en) : { en });

/** Stable option value from its English label: "Space Gray" → space_gray. */
const valueOf = (en: string) =>
  en
    .toLowerCase()
    .replace(/\+/g, "_plus")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");

const opts = (...labels: string[]): AttributeOption[] =>
  labels.map((en) => ({ value: valueOf(en), label: label(en) }));

const swatches = (...colors: [string, string][]): AttributeOption[] =>
  colors.map(([en, hex]) => ({ value: valueOf(en), label: label(en), hex }));

function attr(
  key: string,
  name: string,
  group: string,
  type: AttributeType,
  extra: Partial<AttributeDef> = {},
): AttributeDef {
  return {
    key,
    name: word(name),
    group: word(group),
    type,
    isRequired: false,
    isFilterable: true,
    isVariant: false,
    isIdentity: false,
    better: null,
    ...extra,
  };
}

const num = (
  unit: string,
  min: number,
  max: number,
  extra: Partial<AttributeDef> = {},
) => ({ unit, min, max, ...extra });

// Colors are variant axes everywhere; the palettes follow the canvas.
const color = (...colors: [string, string][]) =>
  attr("color", "Color", "Design", "color", {
    options: swatches(...colors),
    isVariant: true,
  });
const PHONE_COLOR = color(
  ["Black", "#1E1F22"],
  ["White", "#F2F2F2"],
  ["Blue", "#6C8FD4"],
  ["Green", "#9EB49A"],
  ["Pink", "#EBC6CF"],
  ["Titanium", "#B9B4AA"],
  ["Purple", "#B7A6D6"],
  ["Gold", "#E3CFA4"],
  ["Red", "#C8102E"],
  ["Orange", "#E8792B"],
);
const TECH_COLOR = color(
  ["Black", "#1E1F22"],
  ["Silver", "#D9D7D2"],
  ["Space Gray", "#7D7F84"],
  ["White", "#F2F2F2"],
  ["Blue", "#3F63C8"],
  ["Gold", "#D8C29A"],
  ["Green", "#8FA98A"],
  ["Pink", "#E9C3CC"],
  ["Beige", "#D9C7A7"],
);
const WEAR_COLOR = color(
  ["Black", "#1E1F22"],
  ["White", "#F2F2F2"],
  ["Gray", "#8A8D91"],
  ["Navy", "#283652"],
  ["Blue", "#3F63C8"],
  ["Green", "#6F8F6A"],
  ["Red", "#C8102E"],
  ["Beige", "#D9C7A7"],
  ["Brown", "#7A5236"],
  ["Pink", "#E8A6B8"],
  ["Purple", "#7B5EA7"],
  ["Orange", "#E8792B"],
  ["Gold", "#C9A45C"],
);
const JEWEL_COLOR = color(["Gold", "#D4AF37"], ["Silver", "#C4C7CC"]);
const CLOTHING_SIZE = opts("XS", "S", "M", "L", "XL", "XXL", "3XL");
const SHOE_WIDTH = attr("width", "Width", "Size & fit", "select", {
  options: opts("Narrow", "Regular", "Wide"),
});
const SHOE_TYPE = attr("shoe_type", "Shoe type", "General", "multiselect", {
  options: opts("Running", "Casual", "Walking", "Training", "Basketball"),
});
const WATERPROOF = attr("waterproof", "Waterproof", "Features", "boolean");
const CLOTHING = [
  attr("size", "Size", "Size & fit", "select", {
    options: CLOTHING_SIZE,
    isVariant: true,
    isRequired: true,
  }),
  attr("fit", "Fit", "Size & fit", "select", {
    options: opts("Slim", "Regular", "Relaxed", "Oversized"),
  }),
  attr("material", "Material", "Details", "multiselect", {
    options: opts("Cotton", "Polyester", "Denim", "Linen", "Wool blend"),
  }),
];
const shoeSize = (...sizes: string[]) =>
  attr("shoe_size", "Shoe size (US)", "Size & fit", "select", {
    options: opts(...sizes),
    isVariant: true,
    isRequired: true,
  });

type Node = {
  slug: string;
  name: L10n;
  shortName?: L10n;
  icon: string;
  attributes?: AttributeDef[];
  children?: Node[];
};

const TREE: Node[] = [
  {
    slug: "mobile",
    name: t("Mobile", "موبایل", "الهواتف المحمولة", "مۆبایل"),
    icon: "SmartPhone01Icon",
    attributes: [PHONE_COLOR],
    children: [
      {
        slug: "cell-phones",
        name: t("Cell Phones", "گوشی موبایل", "الهواتف المحمولة", "مۆبایل"),
        shortName: t("Phones", "گوشی", "هواتف", "مۆبایل"),
        icon: "SmartPhone01Icon",
        attributes: [
          attr("storage", "Storage", "Performance", "select", {
            options: opts("128 GB", "256 GB", "512 GB", "1 TB"),
            better: "higher",
            isVariant: true,
            isRequired: true,
          }),
          attr("ram", "RAM", "Performance", "select", {
            options: opts("6 GB", "8 GB", "12 GB", "16 GB"),
            better: "higher",
            isRequired: true,
          }),
          attr(
            "screen_size",
            "Screen size",
            "Display",
            "number",
            num("in", 4, 8, { isRequired: true, isIdentity: true }),
          ),
          attr(
            "battery",
            "Battery",
            "Battery",
            "number",
            num("mAh", 1000, 10000, { better: "higher" }),
          ),
          attr(
            "operating_system",
            "Operating system",
            "General",
            "multiselect",
            {
              options: opts("Android", "iOS"),
              isRequired: true,
              isIdentity: true,
            },
          ),
          attr("five_g", "5G", "Connectivity", "boolean"),
        ],
      },
      {
        slug: "cases-covers",
        name: t("Cases & Covers", "قاب و کاور", "جرابات وأغطية", "قاپ و بەرگ"),
        shortName: t("Cases", "قاب", "جرابات", "قاپ"),
        icon: "Layers01Icon",
        attributes: [
          attr("fits_phone", "Fits phone", "General", "multiselect", {
            options: opts(
              "iPhone 18 Pro",
              "iPhone 18 Pro Max",
              "iPhone Duo",
              "iPhone Air",
              "iPhone 17",
              "Galaxy S26 FE",
              "Galaxy Z Fold8",
              "Galaxy Z Fold8 Ultra",
            ),
            isRequired: true,
            isIdentity: true,
          }),
          attr("material", "Material", "Details", "multiselect", {
            options: opts("Silicone", "Clear TPU", "Leather", "Aramid fiber"),
          }),
          attr("magsafe", "MagSafe", "Features", "boolean"),
        ],
      },
      {
        slug: "chargers-cables",
        name: t(
          "Chargers & Cables",
          "شارژر و کابل",
          "شواحن وكابلات",
          "شەحن و کەیبڵ",
        ),
        shortName: t("Chargers", "شارژر", "شواحن", "شەحن"),
        icon: "CableIcon",
        attributes: [
          attr("connector", "Connector", "Connectivity", "multiselect", {
            options: opts("USB-C", "Lightning", "Wireless (Qi2)"),
            isRequired: true,
          }),
          attr(
            "power",
            "Power",
            "Performance",
            "number",
            num("W", 5, 240, { better: "higher" }),
          ),
          attr("cable_length", "Cable length", "Details", "select", {
            options: opts("0.5 m", "1 m", "2 m", "3 m"),
            isVariant: true,
          }),
        ],
      },
    ],
  },
  {
    slug: "laptop",
    name: t("Laptop", "لپ‌تاپ", "حواسيب محمولة", "لاپتۆپ"),
    icon: "LaptopIcon",
    attributes: [TECH_COLOR],
    children: [
      {
        slug: "laptops",
        name: t("Laptops", "لپ‌تاپ", "حواسيب محمولة", "لاپتۆپ"),
        icon: "LaptopIcon",
        attributes: [
          attr(
            "screen_size",
            "Screen size",
            "Display",
            "number",
            num("in", 10, 18, { isRequired: true, isIdentity: true }),
          ),
          attr("processor", "Processor", "Performance", "multiselect", {
            options: opts(
              "Apple M5",
              "Apple M5 Pro",
              "Apple A18 Pro",
              "Intel Core Ultra 5",
              "Intel Core Ultra 7",
              "AMD Ryzen 7",
            ),
            isRequired: true,
            isIdentity: true,
          }),
          attr("ram", "RAM", "Performance", "select", {
            options: opts("8 GB", "16 GB", "32 GB", "64 GB"),
            better: "higher",
            isVariant: true,
            isRequired: true,
          }),
          attr("storage", "Storage", "Performance", "select", {
            options: opts("256 GB", "512 GB", "1 TB", "2 TB"),
            better: "higher",
            isVariant: true,
            isRequired: true,
          }),
          attr("touchscreen", "Touchscreen", "Display", "boolean"),
        ],
      },
      {
        slug: "laptop-accessories",
        name: t(
          "Laptop Accessories",
          "لوازم جانبی لپ‌تاپ",
          "ملحقات الحاسوب المحمول",
          "پێداویستییەکانی لاپتۆپ",
        ),
        shortName: t("Accessories", "لوازم جانبی", "ملحقات", "پێداویستی"),
        icon: "KeyboardIcon",
        attributes: [
          attr("type", "Type", "General", "select", {
            options: opts("Mouse", "Keyboard", "Trackpad", "Hub", "Stand"),
            isRequired: true,
            isIdentity: true,
          }),
          attr("connectivity", "Connectivity", "Connectivity", "multiselect", {
            options: opts("Bluetooth", "Wired", "USB-C"),
          }),
        ],
      },
      {
        slug: "laptop-sleeves",
        name: t(
          "Laptop Sleeves & Bags",
          "کیف و کاور لپ‌تاپ",
          "حقائب وأغطية الحاسوب",
          "جانتا و بەرگی لاپتۆپ",
        ),
        shortName: t("Sleeves", "کیف و کاور", "حقائب", "جانتا"),
        icon: "Briefcase01Icon",
        attributes: [
          attr(
            "fits_laptop",
            "Fits laptop",
            "General",
            "number",
            num("in", 11, 17, { isRequired: true, isIdentity: true }),
          ),
          attr("material", "Material", "Details", "multiselect", {
            options: opts("Polyester", "Wool felt", "Leather"),
          }),
        ],
      },
    ],
  },
  {
    slug: "digital",
    name: t("Digital Goods", "کالای دیجیتال", "السلع الرقمية", "کاڵای دیجیتاڵ"),
    shortName: t("Digital", "دیجیتال", "رقمي", "دیجیتاڵ"),
    icon: "HeadphonesIcon",
    children: [
      {
        slug: "headphones",
        name: t("Headphones", "هدفون", "سماعات رأس", "هێدفۆن"),
        icon: "HeadphonesIcon",
        attributes: [
          attr("type", "Type", "General", "select", {
            options: opts("Over-ear", "On-ear", "In-ear", "Earbuds"),
            isRequired: true,
            isIdentity: true,
          }),
          attr("connectivity", "Connectivity", "Connectivity", "multiselect", {
            options: opts("Bluetooth", "Wired", "USB-C"),
          }),
          TECH_COLOR,
          attr("noise_cancelling", "Noise cancelling", "Features", "boolean"),
          attr(
            "battery_life",
            "Battery life",
            "Battery",
            "number",
            num("h", 1, 100, { better: "higher" }),
          ),
        ],
      },
      {
        slug: "cameras",
        name: t("Cameras", "دوربین", "كاميرات", "کامێرا"),
        icon: "Camera01Icon",
        attributes: [
          attr("camera_type", "Camera type", "General", "select", {
            options: opts("Mirrorless", "DSLR", "Compact", "Action"),
            isRequired: true,
            isIdentity: true,
          }),
          attr(
            "resolution",
            "Resolution",
            "Camera",
            "number",
            num("MP", 8, 200, { better: "higher" }),
          ),
          TECH_COLOR,
          attr("sensor_size", "Sensor size", "Camera", "multiselect", {
            options: opts("Full frame", "APS-C", "Micro Four Thirds", "1-inch"),
          }),
        ],
      },
      {
        slug: "wearables",
        name: t(
          "Wearables",
          "پوشیدنی‌های هوشمند",
          "الأجهزة القابلة للارتداء",
          "ئامێری لەبەرکراو",
        ),
        icon: "SmartWatch01Icon",
        attributes: [
          attr("type", "Type", "General", "select", {
            options: opts("Smartwatch", "Fitness tracker"),
            isRequired: true,
            isIdentity: true,
          }),
          attr("case_size", "Case size", "Design", "number", num("mm", 20, 60)),
          TECH_COLOR,
          attr("works_with", "Works with", "Connectivity", "multiselect", {
            options: opts("iPhone", "Android"),
          }),
          attr("gps", "GPS", "Features", "boolean"),
          WATERPROOF,
        ],
      },
    ],
  },
  {
    slug: "home-appliances",
    name: t(
      "Electric Home Appliances",
      "لوازم خانگی برقی",
      "الأجهزة المنزلية الكهربائية",
      "ئامێرە کارەباییەکانی ماڵ",
    ),
    shortName: t("Appliances", "لوازم برقی", "أجهزة", "ئامێرەکان"),
    icon: "Plug01Icon",
    attributes: [
      attr("room", "Room", "General", "multiselect", {
        options: opts("Kitchen", "Living room", "Bedroom", "Bathroom"),
      }),
      attr("capacity", "Capacity", "Details", "number", num("L", 0.1, 1000)),
      attr("material", "Material", "Details", "multiselect", {
        options: opts("Stainless steel", "Glass"),
      }),
    ],
    children: [
      {
        slug: "tvs",
        name: t("TVs", "تلویزیون", "تلفزيونات", "تەلەڤیزیۆن"),
        icon: "Tv01Icon",
        attributes: [
          attr("display_size", "Screen size", "Display", "select", {
            options: opts(
              "55 in",
              "65 in",
              "75 in",
              "77 in",
              "83 in",
              "85 in",
              "98 in",
              "100 in",
            ),
            isVariant: true,
            isRequired: true,
          }),
          attr("display_type", "Display type", "Display", "select", {
            options: opts(
              "OLED",
              "Micro RGB",
              "Neo QLED",
              "Mini LED",
              "Crystal UHD",
            ),
            isRequired: true,
            isIdentity: true,
          }),
          attr("display_resolution", "Resolution", "Display", "select", {
            options: opts("4K", "8K"),
            isRequired: true,
          }),
          attr(
            "refresh_rate",
            "Refresh rate",
            "Display",
            "number",
            num("Hz", 50, 240, { better: "higher" }),
          ),
        ],
      },
      {
        slug: "refrigerators",
        name: t("Refrigerators", "یخچال و فریزر", "الثلاجات", "سەلاجە"),
        shortName: t("Fridges", "یخچال", "ثلاجات", "سەلاجە"),
        icon: "FridgeIcon",
        attributes: [WEAR_COLOR],
      },
      {
        slug: "washing-machines",
        name: t("Washing Machines", "ماشین لباسشویی", "الغسالات", "جلشۆر"),
        shortName: t("Washers", "لباسشویی", "غسالات", "جلشۆر"),
        icon: "WashingMachineIcon",
        attributes: [WEAR_COLOR],
      },
      {
        slug: "vacuums",
        name: t(
          "Vacuum Cleaners",
          "جاروبرقی",
          "المكانس الكهربائية",
          "گسکی کارەبایی",
        ),
        shortName: t("Vacuums", "جاروبرقی", "مكانس", "گسک"),
        icon: "CleaningBucketIcon",
        attributes: [WEAR_COLOR],
      },
      {
        slug: "dishwashers",
        name: t("Dishwashers", "ماشین ظرفشویی", "غسالات الصحون", "قاپشۆر"),
        icon: "DishWasherIcon",
        attributes: [WEAR_COLOR],
      },
    ],
  },
  {
    slug: "home-kitchen",
    name: t(
      "Home & Kitchen",
      "خانه و آشپزخانه",
      "المنزل والمطبخ",
      "ماڵ و چێشتخانە",
    ),
    shortName: t("Home", "خانه", "المنزل", "ماڵ"),
    icon: "Home01Icon",
    attributes: [
      attr("room", "Room", "General", "multiselect", {
        options: opts("Kitchen", "Living room", "Bedroom", "Bathroom"),
      }),
      attr("material", "Material", "Details", "multiselect", {
        options: opts("Stainless steel", "Wood", "Ceramic", "Glass", "Cotton"),
      }),
      WEAR_COLOR,
      attr("capacity", "Capacity", "Details", "number", num("L", 0.1, 100)),
      attr("dishwasher_safe", "Dishwasher safe", "Features", "boolean"),
    ],
    children: [
      {
        slug: "cookware",
        name: t("Cookware", "ظروف پخت و پز", "أواني الطبخ", "قاپی چێشتلێنان"),
        icon: "Pan01Icon",
      },
      {
        slug: "drinkware",
        name: t(
          "Drinkware",
          "لیوان و فلاسک",
          "أكواب وقوارير",
          "پەرداخ و فلاسک",
        ),
        shortName: t("Drinkware", "لیوان", "أكواب", "پەرداخ"),
        icon: "Coffee01Icon",
      },
      {
        slug: "bathroom",
        name: t("Bath", "حمام و سرویس", "الحمام", "گەرماو"),
        icon: "Bathtub01Icon",
      },
      {
        slug: "storage-organization",
        name: t(
          "Storage & Organization",
          "نظم و نگهداری",
          "التخزين والتنظيم",
          "هەڵگرتن و ڕێکخستن",
        ),
        shortName: t("Storage", "نگهداری", "تخزين", "هەڵگرتن"),
        icon: "ContainerIcon",
      },
      {
        slug: "lighting",
        name: t("Lighting", "روشنایی", "الإضاءة", "ڕووناکی"),
        icon: "FlashIcon",
      },
    ],
  },
  {
    slug: "beauty-personal-care",
    name: t(
      "Beauty & Personal Care",
      "زیبایی و مراقبت شخصی",
      "الجمال والعناية الشخصية",
      "جوانی و چاودێری کەسی",
    ),
    shortName: t("Beauty", "زیبایی", "جمال", "جوانی"),
    icon: "DropletIcon",
    attributes: [
      attr("skin_type", "Skin type", "General", "multiselect", {
        options: opts(
          "All skin types",
          "Dry",
          "Oily",
          "Combination",
          "Sensitive",
        ),
      }),
      attr("form", "Form", "General", "select", {
        options: opts("Cream", "Gel", "Serum", "Oil", "Lotion", "Spray"),
      }),
      attr("volume", "Volume", "Details", "number", num("ml", 5, 1000)),
      attr("fragrance_free", "Fragrance-free", "Features", "boolean"),
      attr("cruelty_free", "Cruelty-free", "Features", "boolean"),
    ],
    children: [
      {
        slug: "skin-care",
        name: t("Skin Care", "مراقبت پوست", "العناية بالبشرة", "چاودێری پێست"),
        shortName: t("Skincare", "مراقبت پوست", "العناية بالبشرة", "پێست"),
        icon: "DropletIcon",
      },
      {
        slug: "natural-organic",
        name: t(
          "Natural & Organic",
          "طبیعی و ارگانیک",
          "طبيعي وعضوي",
          "سروشتی و ئۆرگانیک",
        ),
        shortName: t("Natural", "طبیعی", "طبيعي", "سروشتی"),
        icon: "Leaf01Icon",
      },
      {
        slug: "personal-care",
        name: t(
          "Personal Care",
          "مراقبت شخصی",
          "العناية الشخصية",
          "چاودێری کەسی",
        ),
        icon: "SparklesIcon",
      },
    ],
  },
  {
    slug: "fashion",
    name: t(
      "Fashion & Clothing",
      "مد و پوشاک",
      "الأزياء والملابس",
      "مۆدە و جلوبەرگ",
    ),
    shortName: t("Fashion", "مد و پوشاک", "أزياء", "مۆدە"),
    icon: "Shirt01Icon",
    attributes: [WEAR_COLOR],
    children: [
      {
        slug: "men",
        name: t("Men's", "مردانه", "رجالي", "پیاوان"),
        shortName: t("Men", "مردانه", "رجال", "پیاوان"),
        icon: "Shirt01Icon",
        children: [
          {
            slug: "mens-clothing",
            name: t(
              "Men's Clothing",
              "پوشاک مردانه",
              "ملابس رجالية",
              "جلوبەرگی پیاوان",
            ),
            shortName: t("Clothing", "پوشاک", "ملابس", "جلوبەرگ"),
            icon: "Shirt01Icon",
            attributes: CLOTHING,
          },
          {
            slug: "mens-shoes",
            name: t(
              "Men's Shoes",
              "کفش مردانه",
              "أحذية رجالية",
              "پێڵاوی پیاوان",
            ),
            shortName: t("Shoes", "کفش", "أحذية", "پێڵاو"),
            icon: "RunningShoesIcon",
            attributes: [
              shoeSize(
                "7",
                "7.5",
                "8",
                "8.5",
                "9",
                "9.5",
                "10",
                "10.5",
                "11",
                "11.5",
                "12",
                "13",
                "14",
              ),
              SHOE_WIDTH,
              SHOE_TYPE,
              WATERPROOF,
            ],
          },
        ],
      },
      {
        slug: "women",
        name: t("Women's", "زنانه", "نسائي", "ئافرەتان"),
        shortName: t("Women", "زنانه", "نساء", "ئافرەتان"),
        icon: "Shirt01Icon",
        children: [
          {
            slug: "womens-clothing",
            name: t(
              "Women's Clothing",
              "پوشاک زنانه",
              "ملابس نسائية",
              "جلوبەرگی ئافرەتان",
            ),
            shortName: t("Clothing", "پوشاک", "ملابس", "جلوبەرگ"),
            icon: "Shirt01Icon",
            attributes: CLOTHING,
          },
          {
            slug: "womens-shoes",
            name: t(
              "Women's Shoes",
              "کفش زنانه",
              "أحذية نسائية",
              "پێڵاوی ئافرەتان",
            ),
            shortName: t("Shoes", "کفش", "أحذية", "پێڵاو"),
            icon: "HighHeels01Icon",
            attributes: [
              shoeSize(
                "5",
                "5.5",
                "6",
                "6.5",
                "7",
                "7.5",
                "8",
                "8.5",
                "9",
                "9.5",
                "10",
                "11",
              ),
              attr("heel_height", "Heel height", "Size & fit", "select", {
                options: opts("Flat", "Low", "Mid", "High"),
              }),
              SHOE_WIDTH,
              SHOE_TYPE,
            ],
          },
        ],
      },
      {
        slug: "bags-accessories",
        name: t(
          "Bags & Accessories",
          "کیف و اکسسوری",
          "الحقائب والإكسسوارات",
          "جانتا و ئێکسسوار",
        ),
        shortName: t("Bags", "کیف", "حقائب", "جانتا"),
        icon: "Backpack01Icon",
        attributes: [
          attr("capacity", "Capacity", "Details", "number", num("L", 1, 100)),
          attr(
            "weight",
            "Weight",
            "Details",
            "number",
            num("kg", 0.05, 10, { better: "lower" }),
          ),
        ],
      },
    ],
  },
  {
    slug: "gold-silver",
    name: t("Gold & Silver", "طلا و نقره", "الذهب والفضة", "زێڕ و زیو"),
    icon: "DiamondIcon",
    attributes: [
      JEWEL_COLOR,
      attr("material", "Material", "Details", "multiselect", {
        options: opts("Solid gold", "Gold vermeil", "Sterling silver"),
        isRequired: true,
      }),
    ],
    children: [
      {
        slug: "jewelry-rings",
        name: t("Rings", "انگشتر", "خواتم", "ئەنگوستیلە"),
        icon: "DiamondIcon",
        attributes: [
          attr("ring_size", "Ring size", "Size & fit", "select", {
            options: opts("5", "6", "7", "8"),
            isVariant: true,
            isRequired: true,
          }),
        ],
      },
      {
        slug: "jewelry-necklaces",
        name: t("Necklaces", "گردنبند", "قلادات", "ملوانکە"),
        icon: "DiamondIcon",
      },
      {
        slug: "jewelry-earrings",
        name: t("Earrings", "گوشواره", "أقراط", "گوارە"),
        icon: "DiamondIcon",
      },
      {
        slug: "jewelry-bracelets",
        name: t("Bracelets", "دستبند", "أساور", "بازن"),
        icon: "DiamondIcon",
      },
    ],
  },
];

export function buildCategories(ctx: SeedContext): CategoryDoc[] {
  const docs: CategoryDoc[] = [];
  const walk = (nodes: Node[], ancestors: Types.ObjectId[]) =>
    nodes.forEach((node, order) => {
      const _id = oid(`category:${node.slug}`);
      docs.push({
        _id,
        name: node.name,
        ...(node.shortName && { shortName: node.shortName }),
        slug: node.slug,
        parentId: ancestors.at(-1) ?? null,
        ancestors,
        icon: node.icon,
        // A copy per category, so shared defs never alias between documents.
        attributes: structuredClone(node.attributes ?? []),
        order,
        isActive: true,
        createdAt: ctx.now,
        updatedAt: ctx.now,
      });
      if (node.children) walk(node.children, [...ancestors, _id]);
    });
  walk(TREE, []);
  return docs;
}
