// Approved reviews and Q&A (PRD §3.16) on the best sellers; votes start at
// zero. `orders.ts` makes most of the reviewers buyers. The first buyer's own
// posts show every other status too (PRD §4.15.1).
import type { Types } from "mongoose";

import { LOCALES, type Locale } from "../../src/lib/locale.js";

import type { SeedContext } from "../context.js";
import { DAY, oid, prng, SEED } from "../ids.js";
import type { CategoryDoc } from "./categories.js";
import type { OfferDoc } from "./offers.js";
import { TRANSLATED, type ProductDoc } from "./products.js";
import type { StoreDoc } from "./stores.js";
import type { UserDoc } from "./users.js";

type Status = "pending" | "approved" | "rejected" | "hidden";

export type ReviewDoc = {
  _id: Types.ObjectId;
  productId: Types.ObjectId;
  userId: Types.ObjectId;
  rating: number;
  recommend: "yes" | "unsure" | "no";
  title: string;
  pros: string[];
  cons: string[];
  body: string;
  lang: Locale;
  translations: Partial<
    Record<Locale, Pick<ReviewDoc, "title" | "body" | "pros" | "cons">>
  >;
  isBuyer: boolean;
  storeId?: Types.ObjectId;
  variantLabel?: string;
  likes: number;
  dislikes: number;
  status: Status;
  reason?: string;
  createdAt: Date;
  updatedAt: Date;
};

export type QuestionDoc = {
  _id: Types.ObjectId;
  productId: Types.ObjectId;
  userId: Types.ObjectId;
  body: string;
  lang: Locale;
  translations: Partial<Record<Locale, { body: string }>>;
  answerCount: number;
  likes: number;
  dislikes: number;
  status: Status;
  reason?: string;
  createdAt: Date;
  updatedAt: Date;
};

export type AnswerDoc = {
  _id: Types.ObjectId;
  questionId: Types.ObjectId;
  userId: Types.ObjectId;
  body: string;
  lang: Locale;
  translations: Partial<Record<Locale, { body: string }>>;
  badge: "seller" | "admin" | null;
  likes: number;
  dislikes: number;
  status: Status;
  createdAt: Date;
  updatedAt: Date;
};

// Every text in each locale: the seed stores posts already translated (PRD §4.15).
type Tr = Record<Locale, string>;

// [rating, title, body]
const REVIEWS: [number, Tr, Tr][] = [
  [
    5,
    {
      en: "Exactly what I hoped for",
      fa: "دقیقاً همانی که می‌خواستم",
      ar: "تماماً كما تمنيت",
      ckb: "ڕێک ئەوە بوو کە دەمویست",
    },
    {
      en: "Arrived quickly and well packed. It feels solid and works exactly as described. Very happy with it.",
      fa: "زود رسید و بسته‌بندی‌اش هم خوب بود. محکم است و دقیقاً همان‌طور که گفته شده کار می‌کند. خیلی از آن راضی‌ام.",
      ar: "وصل بسرعة ومغلفاً بعناية. يبدو متيناً ويعمل تماماً كما هو موصوف. أنا سعيد جداً به.",
      ckb: "زوو گەیشت و باش پێچرابوو. بەهێزە و ڕێک وەک باسکراوە کار دەکات. زۆر لێی ڕازیم.",
    },
  ],
  [
    5,
    {
      en: "Worth every cent",
      fa: "واقعاً به پولش می‌ارزد",
      ar: "يستحق كل قرش",
      ckb: "شایەنی هەموو پارەکەیەتی",
    },
    {
      en: "I compared a few options before buying and this one is clearly the best value. No regrets at all.",
      fa: "قبل از خرید چند مدل را با هم مقایسه کردم و این یکی به‌وضوح بهترین انتخاب برای این قیمت است. اصلاً پشیمان نیستم.",
      ar: "قارنت بين عدة خيارات قبل الشراء، وهذا بوضوح الأفضل قيمةً. لست نادماً على الإطلاق.",
      ckb: "پێش کڕین چەند جۆرێکم بەراورد کرد و ئەمە بە ڕوونی باشترین بەهای هەیە. هیچ پەشیمان نیم.",
    },
  ],
  [
    5,
    {
      en: "Excellent quality",
      fa: "کیفیتش عالی است",
      ar: "جودة ممتازة",
      ckb: "کوالیتییەکی نایاب",
    },
    {
      en: "The build quality is excellent and it looks even better in person than in the photos.",
      fa: "کیفیت ساختش عالی است و از نزدیک حتی از عکس‌هایش هم قشنگ‌تر است.",
      ar: "جودة التصنيع ممتازة، ويبدو على الطبيعة أجمل حتى من الصور.",
      ckb: "کوالیتیی دروستکردنەکەی نایابە و لە نزیکەوە لە وێنەکانیش جوانترە.",
    },
  ],
  [
    4,
    {
      en: "Very good, small nitpicks",
      fa: "خیلی خوب، با چند ایراد کوچک",
      ar: "جيد جداً، مع ملاحظات بسيطة",
      ckb: "زۆر باشە، چەند کەموکورتییەکی بچووک",
    },
    {
      en: "Great overall and I use it every day. Only a couple of minor things keep it from five stars.",
      fa: "در کل عالی است و هر روز از آن استفاده می‌کنم. فقط چند نکتهٔ کوچک باعث شد پنج ستاره ندهم.",
      ar: "رائع عموماً وأستخدمه كل يوم. فقط بضعة أمور صغيرة تمنعه من الحصول على خمس نجوم.",
      ckb: "بە گشتی نایابە و هەموو ڕۆژێک بەکاری دەهێنم. تەنها چەند شتێکی بچووک ڕێگرن لە پێنج ئەستێرە.",
    },
  ],
  [
    4,
    {
      en: "Solid choice",
      fa: "انتخاب مطمئنی است",
      ar: "خيار موفق",
      ckb: "هەڵبژاردنێکی باش",
    },
    {
      en: "Does everything I need. Delivery took a day longer than promised, but the product itself is great.",
      fa: "هر کاری لازم دارم انجام می‌دهد. یک روز دیرتر از وعده رسید، ولی خود محصول عالی است.",
      ar: "يؤدي كل ما أحتاجه. تأخر التوصيل يوماً عن الموعد، لكن المنتج نفسه رائع.",
      ckb: "هەموو ئەوەی پێویستمە دەیکات. گەیاندن ڕۆژێک لە بەڵێنەکە درەنگتر بوو، بەڵام بەرهەمەکە خۆی نایابە.",
    },
  ],
  [
    4,
    {
      en: "Happy with the purchase",
      fa: "از خریدم راضی‌ام",
      ar: "راضٍ عن الشراء",
      ckb: "لە کڕینەکە ڕازیم",
    },
    {
      en: "Good quality for the price. I would buy it again and have already recommended it to a friend.",
      fa: "برای این قیمت کیفیت خوبی دارد. باز هم می‌خرمش و به یکی از دوستانم هم پیشنهادش کرده‌ام.",
      ar: "جودة جيدة مقابل السعر. سأشتريه مرة أخرى، وقد نصحت به صديقاً بالفعل.",
      ckb: "بە بەراورد بە نرخەکەی کوالیتیی باشە. دووبارە دەیکڕمەوە و پێشنیارم بۆ هاوڕێیەکیش کردووە.",
    },
  ],
  [
    3,
    { en: "It's fine", fa: "بد نیست", ar: "لا بأس به", ckb: "باشە" },
    {
      en: "Not bad, not amazing. It does the job, but I expected a little more for this price.",
      fa: "نه بد است، نه فوق‌العاده. کارش را انجام می‌دهد، ولی برای این قیمت کمی بیشتر انتظار داشتم.",
      ar: "ليس سيئاً وليس مذهلاً. يؤدي الغرض، لكنني توقعت أكثر قليلاً بهذا السعر.",
      ckb: "نە خراپە، نە سەرسوڕهێنەر. کارەکەی دەکات، بەڵام بەم نرخە چاوەڕێی کەمێک زیاترم دەکرد.",
    },
  ],
  [
    2,
    {
      en: "Not for me",
      fa: "به کار من نیامد",
      ar: "لم يناسبني",
      ckb: "بۆ من نەبوو",
    },
    {
      en: "The quality is OK but it didn't fit my needs as well as I hoped. Returned it within the window.",
      fa: "کیفیتش بد نیست، ولی آن‌طور که امید داشتم به کارم نیامد. در مهلت مرجوعی پسش دادم.",
      ar: "الجودة مقبولة، لكنه لم يلبِّ احتياجاتي كما أملت. أعدته خلال مهلة الإرجاع.",
      ckb: "کوالیتییەکەی باشە، بەڵام وەک هیوام دەخواست پێداویستییەکانمی پڕ نەکردەوە. لە ماوەی گەڕاندنەوەدا گەڕاندمەوە.",
    },
  ],
  [
    1,
    {
      en: "Disappointed",
      fa: "ناامید شدم",
      ar: "خاب أملي",
      ckb: "نائومێد بووم",
    },
    {
      en: "Mine arrived with a scuffed box and the product felt cheaper than the photos suggest.",
      fa: "جعبه‌اش خط‌وخش‌دار رسید و خود محصول هم از چیزی که عکس‌ها نشان می‌دهند ارزان‌تر به نظر می‌رسید.",
      ar: "وصلني بعلبة مخدوشة، وبدا المنتج أرخص مما توحي به الصور.",
      ckb: "قوتووەکەی خوراو گەیشت و بەرهەمەکە لەوەی وێنەکان نیشانی دەدەن هەرزانتر دیار بوو.",
    },
  ],
];
const PROS: Tr[] = [
  {
    en: "Great value",
    fa: "ارزش خرید بالا",
    ar: "قيمة ممتازة",
    ckb: "بەهای نایاب",
  },
  {
    en: "Well made",
    fa: "خوش‌ساخت",
    ar: "مصنوع بإتقان",
    ckb: "باش دروستکراوە",
  },
  {
    en: "Exactly as described",
    fa: "دقیقاً مثل توضیحات",
    ar: "مطابق للوصف تماماً",
    ckb: "ڕێک وەک وەسفەکە",
  },
  { en: "Arrived quickly", fa: "زود رسید", ar: "وصل بسرعة", ckb: "زوو گەیشت" },
  {
    en: "Looks premium",
    fa: "ظاهر لوکس",
    ar: "مظهر فاخر",
    ckb: "ڕواڵەتێکی لوکس",
  },
  {
    en: "Easy to use",
    fa: "استفادهٔ آسان",
    ar: "سهل الاستخدام",
    ckb: "ئاسانە بۆ بەکارهێنان",
  },
];
const CONS: Tr[] = [
  {
    en: "A bit pricey",
    fa: "کمی گران",
    ar: "سعره مرتفع قليلاً",
    ckb: "کەمێک گرانە",
  },
  {
    en: "Packaging could be better",
    fa: "بسته‌بندی می‌توانست بهتر باشد",
    ar: "التغليف يحتاج تحسيناً",
    ckb: "پێچانەوەکەی دەکرا باشتر بێت",
  },
  {
    en: "Limited color choices",
    fa: "رنگ‌بندی محدود",
    ar: "خيارات ألوان محدودة",
    ckb: "ڕەنگی کەم",
  },
  {
    en: "Took a while to ship",
    fa: "ارسالش کمی طول کشید",
    ar: "تأخر الشحن قليلاً",
    ckb: "ناردنەکەی کەمێک کاتی برد",
  },
];

// [question, seller's answer, another shopper's answer], by department.
const QUESTIONS: Record<string, [Tr, Tr, Tr][]> = {
  electronics: [
    [
      {
        en: "Is this the international version?",
        fa: "این نسخهٔ بین‌المللی است؟",
        ar: "هل هذه النسخة الدولية؟",
        ckb: "ئەمە وەشانی نێودەوڵەتییە؟",
      },
      {
        en: "Yes, it is the international version and works with every carrier.",
        fa: "بله، نسخهٔ بین‌المللی است و با همهٔ اپراتورها کار می‌کند.",
        ar: "نعم، إنها النسخة الدولية وتعمل مع جميع شركات الاتصالات.",
        ckb: "بەڵێ، وەشانی نێودەوڵەتییە و لەگەڵ هەموو کۆمپانیاکانی پەیوەندی کار دەکات.",
      },
      {
        en: "Mine works fine with my local SIM.",
        fa: "مال من با سیم‌کارت داخلی‌ام بی‌مشکل کار می‌کند.",
        ar: "جهازي يعمل جيداً مع شريحتي المحلية.",
        ckb: "هی من لەگەڵ سیمکارتە ناوخۆییەکەم باش کار دەکات.",
      },
    ],
    [
      {
        en: "Is it brand new and sealed?",
        fa: "نو و آکبند است؟",
        ar: "هل هو جديد ومختوم؟",
        ckb: "تازە و داخراوە؟",
      },
      {
        en: "Yes, every unit ships brand new in its sealed original box.",
        fa: "بله، همه نو و در جعبهٔ اصلی پلمب‌شده ارسال می‌شوند.",
        ar: "نعم، تُشحن كل قطعة جديدة في علبتها الأصلية المختومة.",
        ckb: "بەڵێ، هەموو دانەیەک تازە و لە قوتووی ڕەسەنی داخراودا دەنێردرێت.",
      },
      {
        en: "Mine arrived sealed.",
        fa: "مال من آکبند رسید.",
        ar: "وصلني مختوماً.",
        ckb: "هی من داخراو گەیشت.",
      },
    ],
    [
      {
        en: "Is the warranty valid in my country?",
        fa: "گارانتی‌اش در کشور من هم معتبر است؟",
        ar: "هل الضمان سارٍ في بلدي؟",
        ckb: "گەرەنتییەکەی لە وڵاتی منیش کار دەکات؟",
      },
      {
        en: "Yes, the warranty is honored in every country we ship to.",
        fa: "بله، گارانتی در همهٔ کشورهایی که به آن‌ها ارسال داریم معتبر است.",
        ar: "نعم، الضمان معتمد في كل البلدان التي نشحن إليها.",
        ckb: "بەڵێ، گەرەنتییەکە لە هەموو ئەو وڵاتانەی بۆیان دەنێرین کار دەکات.",
      },
      {
        en: "I used the warranty once and it went smoothly.",
        fa: "یک بار از گارانتی‌اش استفاده کردم و همه‌چیز راحت پیش رفت.",
        ar: "استخدمت الضمان مرة وسارت الأمور بسلاسة.",
        ckb: "جارێک گەرەنتییەکەم بەکارهێنا و بە ئاسانی تەواو بوو.",
      },
    ],
  ],
  "clothing-shoes-jewelry": [
    [
      {
        en: "Does it run true to size?",
        fa: "سایزش استاندارد است؟",
        ar: "هل المقاس مطابق؟",
        ckb: "قەبارەکەی ڕاستە؟",
      },
      {
        en: "It runs true to size; check the size chart for exact measurements.",
        fa: "بله، سایزش استاندارد است؛ برای اندازه‌های دقیق جدول سایز را ببینید.",
        ar: "المقاس مطابق؛ راجع جدول المقاسات للقياسات الدقيقة.",
        ckb: "قەبارەکەی ڕاستە؛ بۆ پێوانە وردەکان سەیری خشتەی قەبارەکان بکە.",
      },
      {
        en: "I ordered my usual size and it fits perfectly.",
        fa: "سایز همیشگی‌ام را گرفتم و کاملاً اندازه است.",
        ar: "طلبت مقاسي المعتاد وجاء مناسباً تماماً.",
        ckb: "قەبارەی هەمیشەییم داوا کرد و تەواو لەبەرم دەگونجێت.",
      },
    ],
    [
      {
        en: "Does it shrink after washing?",
        fa: "بعد از شستن آب می‌رود؟",
        ar: "هل ينكمش بعد الغسيل؟",
        ckb: "دوای شوشتن بچووک دەبێتەوە؟",
      },
      {
        en: "Wash cold and hang dry; it keeps its shape that way.",
        fa: "با آب سرد بشویید و آویزان خشک کنید؛ این‌طوری فرمش حفظ می‌شود.",
        ar: "اغسله بماء بارد وجففه معلقاً؛ هكذا يحافظ على شكله.",
        ckb: "بە ئاوی سارد بیشۆ و بە هەڵواسین وشکی بکەرەوە؛ بەو شێوەیە شێوەی خۆی دەپارێزێت.",
      },
      {
        en: "Washed it many times, no shrinking.",
        fa: "چند بار شستمش و اصلاً آب نرفت.",
        ar: "غسلته مرات عديدة ولم ينكمش.",
        ckb: "چەندین جار شوشتوومە و بچووک نەبووەتەوە.",
      },
    ],
  ],
  "home-kitchen": [
    [
      {
        en: "Is it easy to clean?",
        fa: "تمیز کردنش راحت است؟",
        ar: "هل تنظيفه سهل؟",
        ckb: "پاککردنەوەی ئاسانە؟",
      },
      {
        en: "Yes, the removable parts wipe clean in seconds.",
        fa: "بله، قطعات جداشدنی‌اش در چند ثانیه تمیز می‌شوند.",
        ar: "نعم، تُنظَّف الأجزاء القابلة للفك في ثوانٍ.",
        ckb: "بەڵێ، پارچە جیابووەکانی لە چەند چرکەیەکدا پاک دەبنەوە.",
      },
      {
        en: "Very easy, I clean mine every week.",
        fa: "خیلی راحت است، من هر هفته تمیزش می‌کنم.",
        ar: "سهل جداً، أنظفه كل أسبوع.",
        ckb: "زۆر ئاسانە، من هەموو هەفتەیەک پاکی دەکەمەوە.",
      },
    ],
    [
      {
        en: "Does it look like the photos in person?",
        fa: "از نزدیک هم شبیه عکس‌هاست؟",
        ar: "هل يبدو على الطبيعة مثل الصور؟",
        ckb: "لە نزیکەوە وەک وێنەکان دیارە؟",
      },
      {
        en: "Yes, the photos show the exact item you receive.",
        fa: "بله، عکس‌ها دقیقاً همان کالایی را نشان می‌دهند که به دستتان می‌رسد.",
        ar: "نعم، تُظهر الصور القطعة نفسها التي ستستلمها.",
        ckb: "بەڵێ، وێنەکان ڕێک ئەو کاڵایە نیشان دەدەن کە وەریدەگریت.",
      },
      {
        en: "Looks even better in person.",
        fa: "از نزدیک حتی قشنگ‌تر است.",
        ar: "يبدو أجمل على الطبيعة.",
        ckb: "لە نزیکەوە جوانتریشە.",
      },
    ],
  ],
  "beauty-personal-care": [
    [
      {
        en: "Is it suitable for sensitive skin?",
        fa: "برای پوست حساس مناسب است؟",
        ar: "هل يناسب البشرة الحساسة؟",
        ckb: "بۆ پێستی هەستیار گونجاوە؟",
      },
      {
        en: "It is dermatologist tested and suitable for sensitive skin.",
        fa: "زیر نظر متخصص پوست آزمایش شده و برای پوست حساس مناسب است.",
        ar: "مُختبر من أطباء الجلد ومناسب للبشرة الحساسة.",
        ckb: "لەلایەن پزیشکی پێستەوە تاقیکراوەتەوە و بۆ پێستی هەستیار گونجاوە.",
      },
      {
        en: "My skin is sensitive and I had no reaction.",
        fa: "پوست من حساس است و هیچ واکنشی نداشتم.",
        ar: "بشرتي حساسة ولم أتعرض لأي تحسس.",
        ckb: "پێستی من هەستیارە و هیچ کاردانەوەیەکم نەبوو.",
      },
    ],
    [
      {
        en: "How long does one bottle last?",
        fa: "یک بطری چقدر دوام می‌آورد؟",
        ar: "كم تدوم العبوة الواحدة؟",
        ckb: "یەک بوتڵ چەند دەخایەنێت؟",
      },
      {
        en: "With daily use, about two to three months.",
        fa: "با استفادهٔ روزانه، حدود دو تا سه ماه.",
        ar: "مع الاستخدام اليومي، نحو شهرين إلى ثلاثة.",
        ckb: "بە بەکارهێنانی ڕۆژانە، نزیکەی دوو بۆ سێ مانگ.",
      },
      {
        en: "About two months for me.",
        fa: "برای من حدود دو ماه.",
        ar: "نحو شهرين بالنسبة لي.",
        ckb: "بۆ من نزیکەی دوو مانگ.",
      },
    ],
  ],
  "sports-outdoors": [
    [
      {
        en: "Is it good for daily training?",
        fa: "برای تمرین روزانه خوب است؟",
        ar: "هل هو مناسب للتمرين اليومي؟",
        ckb: "بۆ ڕاهێنانی ڕۆژانە باشە؟",
      },
      {
        en: "Yes, it is made for daily use and holds up well.",
        fa: "بله، برای استفادهٔ روزانه ساخته شده و خوب دوام می‌آورد.",
        ar: "نعم، مصنوع للاستخدام اليومي ويتحمل جيداً.",
        ckb: "بەڵێ، بۆ بەکارهێنانی ڕۆژانە دروستکراوە و باش بەرگە دەگرێت.",
      },
      {
        en: "I train five days a week and it's still like new.",
        fa: "هفته‌ای پنج روز تمرین می‌کنم و هنوز مثل روز اول است.",
        ar: "أتمرن خمسة أيام في الأسبوع وما زال كالجديد.",
        ckb: "هەفتەی پێنج ڕۆژ ڕاهێنان دەکەم و هێشتا وەک تازە وایە.",
      },
    ],
    [
      {
        en: "Is it water resistant?",
        fa: "ضدآب است؟",
        ar: "هل هو مقاوم للماء؟",
        ckb: "بەرگەی ئاو دەگرێت؟",
      },
      {
        en: "It handles light rain and sweat without a problem.",
        fa: "باران سبک و عرق را بی‌دردسر تحمل می‌کند.",
        ar: "يتحمل المطر الخفيف والعرق دون مشكلة.",
        ckb: "بەرگەی بارانی سووک و ئارەقە دەگرێت بێ کێشە.",
      },
      {
        en: "Survived a rainy hike just fine.",
        fa: "یک کوه‌پیمایی بارانی را بی‌مشکل پشت سر گذاشت.",
        ar: "صمد في رحلة مشي ممطرة دون أي مشكلة.",
        ckb: "لە گەشتێکی بارانیدا بێ کێشە بەرگەی گرت.",
      },
    ],
  ],
  "toys-games": [
    [
      {
        en: "What age is this best for?",
        fa: "برای چه سنی مناسب‌تر است؟",
        ar: "ما العمر الأنسب له؟",
        ckb: "بۆ چ تەمەنێک باشترە؟",
      },
      {
        en: "The recommended age is on the box; younger kids should play with an adult.",
        fa: "سن پیشنهادی روی جعبه نوشته شده؛ بچه‌های کوچک‌تر بهتر است همراه یک بزرگ‌تر بازی کنند.",
        ar: "العمر الموصى به مكتوب على العلبة؛ يُفضَّل أن يلعب الأطفال الأصغر مع شخص بالغ.",
        ckb: "تەمەنی پێشنیارکراو لەسەر قوتووەکە نووسراوە؛ منداڵە بچووکەکان باشترە لەگەڵ کەسێکی گەورە یاری بکەن.",
      },
      {
        en: "My kids love it, ages five and eight.",
        fa: "بچه‌های پنج و هشت ساله‌ام عاشقش هستند.",
        ar: "أطفالي يحبونه، وأعمارهم خمس وثماني سنوات.",
        ckb: "منداڵەکانم کە تەمەنیان پێنج و هەشت ساڵە زۆریان خۆش دەوێت.",
      },
    ],
    [
      {
        en: "Are all pieces included?",
        fa: "همهٔ قطعه‌هایش داخل جعبه هست؟",
        ar: "هل جميع القطع موجودة؟",
        ckb: "هەموو پارچەکانی تێدایە؟",
      },
      {
        en: "Yes, every piece is included and checked before shipping.",
        fa: "بله، همهٔ قطعه‌ها هست و قبل از ارسال بررسی می‌شوند.",
        ar: "نعم، جميع القطع موجودة وتُفحص قبل الشحن.",
        ckb: "بەڵێ، هەموو پارچەکان تێدان و پێش ناردن پشکنینیان بۆ دەکرێت.",
      },
      {
        en: "Everything was in the box.",
        fa: "همه‌چیز توی جعبه بود.",
        ar: "كان كل شيء في العلبة.",
        ckb: "هەموو شتێک لە قوتووەکەدا بوو.",
      },
    ],
  ],
  books: [
    [
      {
        en: "Is this the latest edition?",
        fa: "این آخرین ویرایش است؟",
        ar: "هل هذه أحدث طبعة؟",
        ckb: "ئەمە دوایین چاپە؟",
      },
      {
        en: "Yes, we ship the latest printed edition.",
        fa: "بله، آخرین چاپ را ارسال می‌کنیم.",
        ar: "نعم، نشحن أحدث طبعة مطبوعة.",
        ckb: "بەڵێ، دوایین چاپ دەنێرین.",
      },
      {
        en: "Mine was the latest edition.",
        fa: "مال من آخرین ویرایش بود.",
        ar: "كانت نسختي أحدث طبعة.",
        ckb: "هی من دوایین چاپ بوو.",
      },
    ],
    [
      {
        en: "Is the print size comfortable to read?",
        fa: "اندازهٔ حروفش برای خواندن راحت است؟",
        ar: "هل حجم الخط مريح للقراءة؟",
        ckb: "قەبارەی پیتەکانی بۆ خوێندنەوە ئاسوودەیە؟",
      },
      {
        en: "The print is a standard, comfortable size.",
        fa: "حروفش اندازهٔ استاندارد و راحتی دارد.",
        ar: "الخط بحجم قياسي ومريح.",
        ckb: "پیتەکانی قەبارەیەکی ستاندارد و ئاسوودەیان هەیە.",
      },
      {
        en: "Easy to read, even in the evening.",
        fa: "خواندنش راحت است، حتی شب‌ها.",
        ar: "سهل القراءة حتى في المساء.",
        ckb: "خوێندنەوەی ئاسانە، تەنانەت ئێوارانیش.",
      },
    ],
  ],
};

/** A post as written in `lang`, with its translations (PRD §4.15). */
function writtenIn<W>(lang: Locale, textIn: (l: Locale) => W) {
  return {
    ...textIn(lang),
    lang,
    translations: Object.fromEntries(
      LOCALES.filter((l) => l !== lang).map((l) => [l, textIn(l)]),
    ) as Partial<Record<Locale, W>>,
  };
}

export function buildCommunity(
  ctx: SeedContext,
  products: ProductDoc[],
  offers: OfferDoc[],
  categories: CategoryDoc[],
  stores: StoreDoc[],
  users: UserDoc[],
) {
  const random = prng(SEED + 6);
  const pick = <T>(list: T[]) => list[Math.floor(random() * list.length)]!;
  const buyers = users.filter((u) => u.role === "user" && !u.storeId);
  const byId = new Map(categories.map((c) => [c._id.toHexString(), c]));
  const after = (from: Date) =>
    new Date(
      from.getTime() +
        random() * Math.max(0, ctx.now.getTime() - from.getTime() - DAY),
    );

  const reviews: ReviewDoc[] = [];
  const questions: QuestionDoc[] = [];
  const answers: AnswerDoc[] = [];
  const top = [...products]
    .sort((a, b) => b.stats.salesCount - a.stats.salesCount)
    .slice(0, TRANSLATED);
  for (const p of top) {
    const reviewers = [...buyers]
      .sort(() => random() - 0.5)
      .slice(0, 3 + Math.floor(random() * 6));
    for (const user of reviewers) {
      const [rating, title, body] = pick(REVIEWS);
      const createdAt = after(p.createdAt);
      const pros = rating >= 3 ? [pick(PROS)] : [];
      const cons = rating <= 4 ? [pick(CONS)] : [];
      // Some are written in Persian, to show "Show original" in English.
      const lang = reviews.length % 4 === 1 ? "fa" : "en";
      reviews.push({
        _id: oid(`review:${p.slug}:${user.email}`),
        productId: p._id,
        userId: user._id,
        rating,
        recommend: rating >= 4 ? "yes" : rating === 3 ? "unsure" : "no",
        ...writtenIn(lang, (l) => ({
          title: title[l],
          body: body[l],
          pros: pros.map((t) => t[l]),
          cons: cons.map((t) => t[l]),
        })),
        isBuyer: false,
        likes: 0,
        dislikes: 0,
        status: "approved",
        createdAt,
        updatedAt: createdAt,
      });
    }

    const leaf = byId.get(p.categoryId.toHexString())!;
    const department = byId.get(
      (leaf.ancestors[0] ?? leaf._id).toHexString(),
    )!.slug;
    const sellerIds = new Set(
      offers
        .filter((o) => o.productId.equals(p._id))
        .map((o) => o.storeId.toHexString()),
    );
    const sellers = stores.filter(
      (s) => s.ownerId && sellerIds.has(s._id.toHexString()),
    );
    const pool = QUESTIONS[department]!;
    pool
      .slice(0, 1 + Math.floor(random() * pool.length))
      .forEach(([body, reply, echo], i) => {
        const questionId = oid(`question:${p.slug}:${i}`);
        const createdAt = after(p.createdAt);
        const asker = pick(buyers);
        const store = sellers.length ? pick(sellers) : undefined;
        const replies: [Types.ObjectId, Tr, AnswerDoc["badge"]][] = [
          store
            ? [store.ownerId!, reply, "seller"]
            : [oid("user:admin"), reply, "admin"],
          ...(random() < 0.6
            ? [
                [pick(buyers.filter((b) => b !== asker))._id, echo, null] as [
                  Types.ObjectId,
                  Tr,
                  null,
                ],
              ]
            : []),
        ];
        replies.forEach(([userId, text, badge], j) => {
          const at = after(createdAt);
          answers.push({
            _id: oid(`answer:${p.slug}:${i}:${j}`),
            questionId,
            userId,
            // A shopper's answer now and then in Persian; a seller's in English.
            ...writtenIn(badge || answers.length % 3 ? "en" : "fa", (l) => ({
              body: text[l],
            })),
            badge,
            likes: 0,
            dislikes: 0,
            status: "approved",
            createdAt: at,
            updatedAt: at,
          });
        });
        questions.push({
          _id: questionId,
          productId: p._id,
          userId: asker._id,
          ...writtenIn(questions.length % 3 === 1 ? "fa" : "en", (l) => ({
            body: body[l],
          })),
          answerCount: replies.length,
          likes: 0,
          dislikes: 0,
          status: "approved",
          createdAt,
          updatedAt: createdAt,
        });
      });
  }

  // The first buyer (user@example.com) sees In review, Rejected and Hidden in
  // Account → Reviews & questions.
  const own = (posts: (ReviewDoc | QuestionDoc)[]) =>
    posts
      .filter((x) => x.userId.equals(buyers[0]!._id))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const [pending, rejected, hidden] = own(reviews);
  Object.assign(pending ?? {}, { status: "pending" });
  Object.assign(rejected ?? {}, {
    status: "rejected",
    reason: "Links and ads aren't allowed in reviews.",
  });
  Object.assign(hidden ?? {}, {
    status: "hidden",
    reason: "It included a phone number.",
  });
  const [waiting, refused] = own(questions);
  Object.assign(waiting ?? {}, { status: "pending" });
  Object.assign(refused ?? {}, {
    status: "rejected",
    reason: "Phone numbers and offers outside Vendora aren't allowed.",
  });
  // A question nobody sees yet has no answers.
  const unseen = new Set(
    [waiting, refused].flatMap((q) => (q ? [String(q._id)] : [])),
  );
  for (const q of questions) if (unseen.has(String(q._id))) q.answerCount = 0;
  return {
    reviews,
    questions,
    answers: answers.filter((a) => !unseen.has(String(a.questionId))),
  };
}
