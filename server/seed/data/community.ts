// Approved reviews and Q&A (PRD §3.16) on the best sellers; votes start at
// zero. `orders.ts` makes most of the reviewers buyers.
import type { Types } from "mongoose";

import type { SeedContext } from "../context.js";
import { DAY, oid, prng, SEED } from "../ids.js";
import type { CategoryDoc } from "./categories.js";
import type { OfferDoc } from "./offers.js";
import { TRANSLATED, type ProductDoc } from "./products.js";
import type { StoreDoc } from "./stores.js";
import type { UserDoc } from "./users.js";

type Status = "approved";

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
  isBuyer: boolean;
  storeId?: Types.ObjectId;
  variantLabel?: string;
  likes: number;
  dislikes: number;
  status: Status;
  createdAt: Date;
  updatedAt: Date;
};

export type QuestionDoc = {
  _id: Types.ObjectId;
  productId: Types.ObjectId;
  userId: Types.ObjectId;
  body: string;
  answerCount: number;
  likes: number;
  dislikes: number;
  status: Status;
  createdAt: Date;
  updatedAt: Date;
};

export type AnswerDoc = {
  _id: Types.ObjectId;
  questionId: Types.ObjectId;
  userId: Types.ObjectId;
  body: string;
  badge: "seller" | "admin" | null;
  likes: number;
  dislikes: number;
  status: Status;
  createdAt: Date;
  updatedAt: Date;
};

// [rating, title, body]
const REVIEWS: [number, string, string][] = [
  [
    5,
    "Exactly what I hoped for",
    "Arrived quickly and well packed. It feels solid and works exactly as described. Very happy with it.",
  ],
  [
    5,
    "Worth every cent",
    "I compared a few options before buying and this one is clearly the best value. No regrets at all.",
  ],
  [
    5,
    "Excellent quality",
    "The build quality is excellent and it looks even better in person than in the photos.",
  ],
  [
    4,
    "Very good, small nitpicks",
    "Great overall and I use it every day. Only a couple of minor things keep it from five stars.",
  ],
  [
    4,
    "Solid choice",
    "Does everything I need. Delivery took a day longer than promised, but the product itself is great.",
  ],
  [
    4,
    "Happy with the purchase",
    "Good quality for the price. I would buy it again and have already recommended it to a friend.",
  ],
  [
    3,
    "It's fine",
    "Not bad, not amazing. It does the job, but I expected a little more for this price.",
  ],
  [
    2,
    "Not for me",
    "The quality is OK but it didn't fit my needs as well as I hoped. Returned it within the window.",
  ],
  [
    1,
    "Disappointed",
    "Mine arrived with a scuffed box and the product felt cheaper than the photos suggest.",
  ],
];
const PROS = [
  "Great value",
  "Well made",
  "Exactly as described",
  "Arrived quickly",
  "Looks premium",
  "Easy to use",
];
const CONS = [
  "A bit pricey",
  "Packaging could be better",
  "Limited color choices",
  "Took a while to ship",
];

// [question, seller's answer, another shopper's answer], by department.
const QUESTIONS: Record<string, [string, string, string][]> = {
  electronics: [
    [
      "Is this the international version?",
      "Yes, it is the international version and works with every carrier.",
      "Mine works fine with my local SIM.",
    ],
    [
      "Is it brand new and sealed?",
      "Yes, every unit ships brand new in its sealed original box.",
      "Mine arrived sealed.",
    ],
    [
      "Is the warranty valid in my country?",
      "Yes, the warranty is honored in every country we ship to.",
      "I used the warranty once and it went smoothly.",
    ],
  ],
  "clothing-shoes-jewelry": [
    [
      "Does it run true to size?",
      "It runs true to size; check the size chart for exact measurements.",
      "I ordered my usual size and it fits perfectly.",
    ],
    [
      "Does it shrink after washing?",
      "Wash cold and hang dry; it keeps its shape that way.",
      "Washed it many times, no shrinking.",
    ],
  ],
  "home-kitchen": [
    [
      "Is it easy to clean?",
      "Yes, the removable parts wipe clean in seconds.",
      "Very easy, I clean mine every week.",
    ],
    [
      "Does it look like the photos in person?",
      "Yes, the photos show the exact item you receive.",
      "Looks even better in person.",
    ],
  ],
  "beauty-personal-care": [
    [
      "Is it suitable for sensitive skin?",
      "It is dermatologist tested and suitable for sensitive skin.",
      "My skin is sensitive and I had no reaction.",
    ],
    [
      "How long does one bottle last?",
      "With daily use, about two to three months.",
      "About two months for me.",
    ],
  ],
  "sports-outdoors": [
    [
      "Is it good for daily training?",
      "Yes, it is made for daily use and holds up well.",
      "I train five days a week and it's still like new.",
    ],
    [
      "Is it water resistant?",
      "It handles light rain and sweat without a problem.",
      "Survived a rainy hike just fine.",
    ],
  ],
  "toys-games": [
    [
      "What age is this best for?",
      "The recommended age is on the box; younger kids should play with an adult.",
      "My kids love it, ages five and eight.",
    ],
    [
      "Are all pieces included?",
      "Yes, every piece is included and checked before shipping.",
      "Everything was in the box.",
    ],
  ],
  books: [
    [
      "Is this the latest edition?",
      "Yes, we ship the latest printed edition.",
      "Mine was the latest edition.",
    ],
    [
      "Is the print size comfortable to read?",
      "The print is a standard, comfortable size.",
      "Easy to read, even in the evening.",
    ],
  ],
};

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
      reviews.push({
        _id: oid(`review:${p.slug}:${user.email}`),
        productId: p._id,
        userId: user._id,
        rating,
        recommend: rating >= 4 ? "yes" : rating === 3 ? "unsure" : "no",
        title,
        pros: rating >= 3 ? [pick(PROS)] : [],
        cons: rating <= 4 ? [pick(CONS)] : [],
        body,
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
        const replies: [Types.ObjectId, string, AnswerDoc["badge"]][] = [
          store
            ? [store.ownerId!, reply, "seller"]
            : [oid("user:admin"), reply, "admin"],
          ...(random() < 0.6
            ? [
                [pick(buyers.filter((b) => b !== asker))._id, echo, null] as [
                  Types.ObjectId,
                  string,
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
            body: text,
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
          body,
          answerCount: replies.length,
          likes: 0,
          dislikes: 0,
          status: "approved",
          createdAt,
          updatedAt: createdAt,
        });
      });
  }
  return { reviews, questions, answers };
}
