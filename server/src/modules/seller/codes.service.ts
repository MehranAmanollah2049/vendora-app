// The store's own discount codes (PRD §4.14) and their one announcement to
// past buyers (§4.14.1). The admin's platform codes (10L) are the same with
// `storeId: null`: no store, Vendora pays, and they reach every buyer.
import { trusted, Types } from "mongoose";

import { afterResponse } from "../../lib/after-response.js";
import { realtime } from "../../lib/drivers/realtime.js";
import { jobs, onJob } from "../../lib/drivers/jobs.js";
import {
  ConflictError,
  isDuplicateKeyError,
  NotFoundError,
  ValidationError,
} from "../../lib/errors.js";
import { localize, type Locale } from "../../lib/locale.js";
import { Brand } from "../catalog/brand.model.js";
import { Category } from "../catalog/category.model.js";
import { Offer } from "../catalog/offer.model.js";
import { Product } from "../catalog/product.model.js";
import { Redemption } from "../discounts/redemption.model.js";
import {
  DiscountCode,
  type DiscountCodeFields,
} from "../discounts/discount-code.model.js";
import { Notification } from "../notifications/notification.model.js";
import { Order } from "../orders/order.model.js";
import { Shipment } from "../orders/shipment.model.js";
import { userChannel } from "../realtime/realtime.service.js";
import { Store } from "../stores/store.model.js";
import { User } from "../users/user.model.js";
import type {
  CodePatch,
  CodeScopeQuery,
  NewCodeInput,
} from "./seller.schemas.js";
import type { CodeScopeOption, CodeStats, SellerCode } from "./seller.types.js";

/** A store's id, or `null` for the platform's own codes. */
type Owner = Types.ObjectId | null;

export const CODES_PER_PAGE = 20;
const SCOPE_OPTIONS = 20;
const BATCH = 500;
/** Under the 24.8 days a timer can wait; a later start waits again. */
const MAX_WAIT_SECONDS = 20 * 24 * 60 * 60;

function statusOf(
  c: DiscountCodeFields,
  now = new Date(),
): SellerCode["status"] {
  if (!c.isActive) return "paused";
  if (c.endsAt && c.endsAt <= now) return "expired";
  if (c.totalLimit !== undefined && c.usedCount >= c.totalLimit)
    return "used_up";
  if (c.startsAt > now) return "scheduled";
  return "active";
}

async function toRows(
  codes: DiscountCodeFields[],
  locale: Locale,
): Promise<SellerCode[]> {
  const ids = (k: "categoryIds" | "brandIds") =>
    trusted({ $in: codes.flatMap((c) => c.scope[k] ?? []) });
  const [categories, brands, given] = await Promise.all([
    Category.find({ _id: ids("categoryIds") })
      .select("name")
      .lean(),
    Brand.find({ _id: ids("brandIds") })
      .select("name")
      .lean(),
    Redemption.aggregate<{ _id: Types.ObjectId; amount: number }>([
      { $match: { codeId: trusted({ $in: codes.map((c) => c._id) }) } },
      { $group: { _id: "$codeId", amount: { $sum: "$amount" } } },
    ]),
  ]);
  const names = new Map(
    [...categories, ...brands].map((d) => [
      d._id.toHexString(),
      localize(d.name, locale),
    ]),
  );
  const named = (list: Types.ObjectId[] = []) =>
    list.flatMap((id) => {
      const name = names.get(id.toHexString());
      return name ? [{ id: id.toHexString(), name }] : [];
    });
  return codes.map((c) => ({
    id: c._id.toHexString(),
    code: c.code,
    type: c.type,
    value: c.value,
    maxDiscount: c.maxDiscount ?? null,
    minSubtotal: c.minSubtotal,
    startsAt: c.startsAt,
    endsAt: c.endsAt ?? null,
    totalLimit: c.totalLimit ?? null,
    perUserLimit: c.perUserLimit,
    usedCount: c.usedCount,
    given: given.find((g) => g._id.equals(c._id))?.amount ?? 0,
    isActive: c.isActive,
    status: statusOf(c),
    scope: {
      categories: named(c.scope.categoryIds),
      brands: named(c.scope.brandIds),
    },
    announcement: c.announcedAt
      ? { at: c.announcedAt, count: c.announcedTo ?? null }
      : null,
  }));
}

/** The store's codes, newest first, 20 a page, with their usage. */
export async function listCodes(
  storeId: Owner,
  page: number,
  locale: Locale,
): Promise<{ data: SellerCode[]; total: number; stats: CodeStats }> {
  const [codes, total, stats] = await Promise.all([
    DiscountCode.find({ storeId })
      .sort({ _id: -1 })
      .skip((page - 1) * CODES_PER_PAGE)
      .limit(CODES_PER_PAGE)
      .lean(),
    DiscountCode.countDocuments({ storeId }),
    codeStats(storeId),
  ]);
  return { data: await toRows(codes, locale), total, stats };
}

/** Uses in the last 30 days, cents taken off so far, codes active now. */
async function codeStats(storeId: Owner): Promise<CodeStats> {
  const now = new Date();
  const since = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const codes = await DiscountCode.find({ storeId })
    .select("isActive startsAt endsAt totalLimit usedCount")
    .lean();
  const [sums] = await Redemption.aggregate<{ given: number; recent: number }>([
    { $match: { codeId: trusted({ $in: codes.map((c) => c._id) }) } },
    {
      $group: {
        _id: null,
        given: { $sum: "$amount" },
        recent: { $sum: { $cond: [{ $gte: ["$createdAt", since] }, 1, 0] } },
      },
    },
  ]);
  return {
    redemptions: sums?.recent ?? 0,
    given: sums?.given ?? 0,
    active: codes.filter((c) => statusOf(c, now) === "active").length,
  };
}

const oneRow = async (code: DiscountCodeFields, locale: Locale) =>
  (await toRows([code], locale))[0]!;

/** The rules across fields, on the code as it will be saved. */
function check(
  c: Pick<DiscountCodeFields, "type" | "value" | "startsAt"> & {
    endsAt?: Date | null;
  },
) {
  if (c.type === "percent" && c.value > 90)
    throw new ValidationError({ value: "From 1% to 90%" });
  if (c.endsAt && c.endsAt <= c.startsAt)
    throw new ValidationError({ endsAt: "After the start date" });
}

const taken = (error: unknown) => {
  if (isDuplicateKeyError(error))
    throw new ValidationError({ code: "This code is taken" });
  throw error;
};

/** Maps the API's fields onto the stored ones (`null` clears). */
function fieldsOf(input: CodePatch) {
  const {
    announce: _,
    maxDiscount,
    totalLimit,
    endsAt,
    scope,
    ...rest
  } = input;
  return {
    set: {
      ...rest,
      ...(maxDiscount != null && { maxDiscount }),
      ...(totalLimit != null && { totalLimit }),
      ...(endsAt != null && { endsAt }),
      ...(scope && {
        scope: {
          categoryIds: scope.categoryIds.map((id) => new Types.ObjectId(id)),
          brandIds: scope.brandIds.map((id) => new Types.ObjectId(id)),
        },
      }),
    },
    unset: {
      ...(maxDiscount === null && { maxDiscount: 1 as const }),
      ...(totalLimit === null && { totalLimit: 1 as const }),
      ...(endsAt === null && { endsAt: 1 as const }),
    },
  };
}

export async function createCode(
  storeId: Owner,
  input: NewCodeInput,
  locale: Locale,
): Promise<SellerCode> {
  const { set } = fieldsOf(input);
  // A fixed code has no cap.
  if (set.type === "fixed") delete set.maxDiscount;
  check(input);
  const code = await DiscountCode.create({ ...set, storeId }).catch(taken);
  if (input.announce) return announceCode(storeId, code.id, locale);
  return oneRow(code.toObject(), locale);
}

export async function updateCode(
  storeId: Owner,
  id: string,
  patch: CodePatch,
  locale: Locale,
): Promise<SellerCode> {
  const old = await DiscountCode.findOne({ _id: id, storeId }).lean();
  if (!old) throw new NotFoundError("Code not found");
  const { set, unset } = fieldsOf(patch);
  check({ ...old, ...set, ...(unset.endsAt && { endsAt: undefined }) });
  if ((set.type ?? old.type) === "fixed") {
    delete set.maxDiscount;
    Object.assign(unset, { maxDiscount: 1 });
  }
  const code = await DiscountCode.findOneAndUpdate(
    { _id: id, storeId },
    { $set: set, $unset: unset },
    { returnDocument: "after" },
  )
    .lean()
    .catch(taken);
  if (!code) throw new NotFoundError("Code not found");
  if (patch.announce && !code.announcedAt)
    return announceCode(storeId, id, locale);
  return oneRow(code, locale);
}

/** Past orders keep their discount: they hold the code's text. */
export async function deleteCode(storeId: Owner, id: string): Promise<void> {
  const { deletedCount } = await DiscountCode.deleteOne({ _id: id, storeId });
  if (deletedCount === 0) throw new NotFoundError("Code not found");
}

/** Users with a paid order from the store (cancelled after paying counts)
 * and promotions on (PRD §4.14.1); every one with promotions on for a
 * platform code.
 * shortcut: reads every order id of the store, fine for a simulation's few thousand; upgrade to an aggregation with `$lookup` when stores grow. */
async function pastBuyers(storeId: Owner): Promise<Types.ObjectId[]> {
  const everyone = {
    status: "active" as const,
    "notificationPrefs.promotions": trusted({ $ne: false }),
  };
  if (!storeId) return User.distinct("_id", everyone);
  const orderIds = await Shipment.distinct("orderId", {
    storeId,
    "history.status": "paid",
  });
  const userIds = await Order.distinct("userId", {
    _id: trusted({ $in: orderIds }),
  });
  return User.distinct("_id", { _id: trusted({ $in: userIds }), ...everyone });
}

export const audienceSize = async (storeId: Owner) =>
  (await pastBuyers(storeId)).length;

/** "Announce to buyers": once, an active code that hasn't ended. One that
 * starts later goes out at its start. */
export async function announceCode(
  storeId: Owner,
  id: string,
  locale: Locale,
): Promise<SellerCode> {
  const code = await DiscountCode.findOne({ _id: id, storeId }).lean();
  if (!code) throw new NotFoundError("Code not found");
  if (code.announcedAt) throw alreadyAnnounced();
  const now = new Date();
  if (!code.isActive || (code.endsAt && code.endsAt <= now)) {
    throw new ConflictError(
      "CONFLICT",
      "Only an active code that hasn't ended can be announced",
    );
  }
  const at = code.startsAt > now ? code.startsAt : now;
  const claimed = await DiscountCode.findOneAndUpdate(
    { _id: id, announcedAt: trusted({ $exists: false }) },
    { announcedAt: at },
    { returnDocument: "after" },
  ).lean();
  if (!claimed) throw alreadyAnnounced();
  if (at !== now) {
    await scheduleAnnouncement(claimed);
    return oneRow(claimed, locale);
  }
  // Counted now, so the row says how many it reached; sent after the answer.
  await sendAnnouncement(id, true);
  const sent = await DiscountCode.findById(id).lean();
  return oneRow(sent ?? claimed, locale);
}

const alreadyAnnounced = () =>
  new ConflictError("ALREADY_ANNOUNCED", "This code was already announced");

const scheduleAnnouncement = ({
  _id,
  startsAt,
}: Pick<DiscountCodeFields, "_id" | "startsAt">) =>
  jobs().publish(
    "announce-code",
    { codeId: _id.toHexString() },
    Math.min(
      MAX_WAIT_SECONDS,
      Math.max(0, Math.ceil((startsAt.getTime() - Date.now()) / 1000)),
    ),
  );

onJob("announce-code", async ({ codeId }) => {
  await sendAnnouncement(String(codeId));
});

/** The local job timers end with the process: a new one starts them again. */
export async function resumeAnnouncements(): Promise<void> {
  const waiting = await DiscountCode.find({
    announcedAt: trusted({ $exists: true }),
    announcedTo: trusted({ $exists: false }),
  })
    .select("startsAt")
    .lean();
  await Promise.all(waiting.map(scheduleAnnouncement));
}

/** Sends the `promotions` notification to the past buyers, one each; a
 * second run sends nothing. A code paused or ended meanwhile reaches no one.
 * `later`: the notifications go out after the response. */
export async function sendAnnouncement(
  id: string,
  later = false,
): Promise<void> {
  const code = await DiscountCode.findById(id).lean();
  if (!code || code.announcedTo !== undefined) return;
  if (code.startsAt > new Date()) return scheduleAnnouncement(code);
  const live = statusOf(code) === "active";
  const [store, users] = await Promise.all([
    // A platform code comes from Vendora and opens the home page.
    Store.findOne(code.storeId ? { _id: code.storeId } : { isPlatform: true })
      .select("name slug")
      .lean(),
    live ? pastBuyers(code.storeId) : [],
  ]);
  const to = store ? users : [];
  // Counted and claimed together, so two runs never both send.
  const { modifiedCount } = await DiscountCode.updateOne(
    { _id: code._id, announcedTo: trusted({ $exists: false }) },
    { announcedTo: to.length },
  );
  if (modifiedCount === 0 || !store) return;
  const params = {
    store: store.name,
    code: code.code,
    type: code.type,
    // Dollars for a fixed code, so the text formats it as money.
    value: code.type === "fixed" ? code.value / 100 : code.value,
    min: code.minSubtotal / 100,
    // 0: it never ends.
    ends: code.endsAt?.getTime() ?? 0,
  };
  const deliver = async () => {
    for (let i = 0; i < to.length; i += BATCH) {
      const batch = to.slice(i, i + BATCH);
      const saved = await Notification.insertMany(
        batch.map((userId) => ({
          userId,
          category: "promotions",
          type: "code.announced",
          params,
          link: code.storeId ? `/store/${store.slug}` : "/",
        })),
      );
      await Promise.all(
        saved.map((n) =>
          realtime().publish(userChannel(n.userId), "notification.created", {
            id: n.id,
          }),
        ),
      );
    }
  };
  if (later) afterResponse("code announcement", deliver);
  else await deliver();
}

/** Categories (leaves) or brands of the store's own offers (the whole
 * catalog's for a platform code), the most products first, matching `q` in
 * the page's language or in English. */
export async function codeScope(
  storeId: Owner,
  { kind, q }: CodeScopeQuery,
  locale: Locale,
): Promise<CodeScopeOption[]> {
  const productIds =
    storeId && (await Offer.distinct("productId", { storeId }));
  const key = kind === "category" ? "categoryId" : "brandId";
  const products = await Product.find(
    productIds ? { _id: trusted({ $in: productIds }) } : {},
  )
    .select(key)
    .lean();
  const counts = new Map<string, number>();
  for (const p of products) {
    const id = p[key]?.toHexString();
    if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const Model = kind === "category" ? Category : Brand;
  const docs = await (Model as typeof Brand)
    .find({ _id: trusted({ $in: [...counts.keys()] }) })
    .select("name")
    .lean();
  const wanted = q.toLowerCase();
  return docs
    .map((d) => ({
      id: d._id.toHexString(),
      name: localize(d.name, locale),
      en: d.name.en,
      productCount: counts.get(d._id.toHexString())!,
    }))
    .filter(
      ({ name, en }) =>
        !wanted ||
        name.toLowerCase().includes(wanted) ||
        en.toLowerCase().includes(wanted),
    )
    .sort(
      (a, b) => b.productCount - a.productCount || a.name.localeCompare(b.name),
    )
    .slice(0, SCOPE_OPTIONS)
    .map(({ en: _, ...option }) => option);
}
