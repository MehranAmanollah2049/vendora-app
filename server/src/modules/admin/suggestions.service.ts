// Catalog → Edit suggestions (PRD §4.1.2, §12.8): sellers' fixes to live
// product pages; an admin approves (a title or description is applied) or
// rejects with a reason.
import { trusted, type ClientSession, type Types } from "mongoose";

import { afterCommit, inTransaction } from "../../lib/after-commit.js";
import { realtime } from "../../lib/drivers/realtime.js";
import { ConflictError, NotFoundError } from "../../lib/errors.js";
import { localize, type Locale } from "../../lib/locale.js";
import { searchTextOf } from "../../lib/search.js";
import { scheduleAuto, waitingAt } from "../autoprocess/auto-schedule.js";
import { Brand } from "../catalog/brand.model.js";
import { Category } from "../catalog/category.model.js";
import { withInherited } from "../catalog/product-detail.service.js";
import { Product } from "../catalog/product.model.js";
import {
  Suggestion,
  type SuggestionFields,
} from "../catalog/suggestion.model.js";
import { notify } from "../notifications/notification.service.js";
import { storeChannel } from "../realtime/realtime.service.js";
import { Store } from "../stores/store.model.js";
import type {
  AdminSuggestion,
  SuggestionCounts,
  SuggestionTab,
} from "./admin.types.js";

export const ADMIN_SUGGESTIONS_PER_PAGE = 20;
const TABS: SuggestionTab[] = ["pending", "approved", "rejected"];

/** One tab: the oldest waiting first, the newest decided first. */
export async function listAdminSuggestions(
  status: SuggestionTab,
  page: number,
  locale: Locale,
): Promise<{
  data: AdminSuggestion[];
  total: number;
  counts: SuggestionCounts;
}> {
  const sort = status === "pending" ? 1 : -1;
  const [rows, counts] = await Promise.all([
    Suggestion.find({ status })
      .sort({ createdAt: sort, _id: sort })
      .skip((page - 1) * ADMIN_SUGGESTIONS_PER_PAGE)
      .limit(ADMIN_SUGGESTIONS_PER_PAGE)
      .lean(),
    Promise.all(TABS.map((s) => Suggestion.countDocuments({ status: s }))),
  ]);
  const [products, stores] = await Promise.all([
    Product.find({ _id: trusted({ $in: rows.map((s) => s.productId) }) })
      .select("slug title description images")
      .lean(),
    Store.find({ _id: trusted({ $in: rows.map((s) => s.storeId) }) })
      .select("name logo")
      .lean(),
  ]);
  const data = rows.flatMap((s): AdminSuggestion[] => {
    const p = products.find((x) => x._id.equals(s.productId));
    const store = stores.find((x) => x._id.equals(s.storeId));
    if (!p) return [];
    const text = s.field === "title" || s.field === "description";
    return [
      {
        id: s._id.toHexString(),
        product: {
          id: p._id.toHexString(),
          slug: p.slug,
          title: localize(p.title, locale),
          image: p.images[0]?.url ?? null,
        },
        store: store
          ? {
              id: store._id.toHexString(),
              name: store.name,
              logo: store.logo ?? null,
            }
          : null,
        field: s.field,
        // What the page says now, or said before an approval changed it.
        now: !text
          ? null
          : s.status === "approved"
            ? (s.previous ?? null)
            : p[s.field as "title" | "description"].en,
        text: s.text,
        status: s.status,
        reason: s.status === "rejected" ? (s.reason ?? null) : null,
        createdAt: s.createdAt.toISOString(),
        autoAt: waitingAt(s),
      },
    ];
  });
  return {
    data,
    total: counts[TABS.indexOf(status)]!,
    counts: Object.fromEntries(
      TABS.map((t, i) => [t, counts[i]!]),
    ) as SuggestionCounts,
  };
}

const refuse = () =>
  new ConflictError("INVALID_TRANSITION", "This suggestion changed meanwhile");

async function suggestionOf(id: string) {
  const s = await Suggestion.findById(id).lean();
  if (!s) throw new NotFoundError("Suggestion not found");
  return s;
}

/** Sets the product's English title or description, and its search text
 * with a new title. */
async function applyText(
  session: ClientSession,
  s: Pick<SuggestionFields, "productId" | "field">,
  text: string,
) {
  const product = await Product.findById(s.productId)
    .select("title brandId categoryId")
    .session(session)
    .lean();
  if (!product) throw new NotFoundError("Product not found");
  const $set: Record<string, unknown> = { [`${s.field}.en`]: text };
  if (s.field === "title") {
    const [brand, category] = await Promise.all([
      Brand.findById(product.brandId).select("name").lean(),
      Category.findById(product.categoryId)
        .select("name slug ancestors attributes")
        .lean(),
    ]);
    const path = category ? (await withInherited(category)).path : [];
    $set.searchText = searchTextOf(
      [
        { ...product.title, en: text },
        ...(brand ? [brand.name] : []),
        ...path.map((c) => c.name),
      ].flatMap((t) => Object.values(t)),
    );
  }
  await Product.updateOne({ _id: s.productId }, { $set }, { session });
}

/** My products and its badge refresh; with `type`, its sender hears it. */
function tellStore(
  session: ClientSession,
  s: Pick<SuggestionFields, "storeId" | "userId" | "productId">,
  type?: "suggestion.approved" | "suggestion.rejected",
) {
  afterCommit(session, "suggestion decided", async () => {
    await realtime().publish(storeChannel(s.storeId), "product.updated", {});
    if (!type) return;
    const product = await Product.findById(s.productId).select("title").lean();
    await notify(s.userId, {
      category: "seller",
      type,
      params: { product: product?.title.en ?? "" },
      link: "/seller/products?tab=suggestions",
    });
  });
}

/**
 * Approves a suggestion (PRD §4.1.2): a title or description becomes the
 * product's English text (the old one is kept for Undo); a photos or specs
 * note was applied by editing the product. Auto-process calls it too (11A).
 */
export async function approveSuggestion(
  id: string,
  by: Types.ObjectId | "auto",
): Promise<void> {
  const s = await suggestionOf(id);
  const text = s.field === "title" || s.field === "description";
  await inTransaction(async (session) => {
    const product = text
      ? await Product.findById(s.productId)
          .select(s.field)
          .session(session)
          .lean()
      : null;
    const { modifiedCount } = await Suggestion.updateOne(
      { _id: s._id, status: "pending" },
      {
        $set: {
          status: "approved",
          decidedBy: by,
          ...(product && {
            previous: product[s.field as "title" | "description"].en,
          }),
        },
      },
      { session },
    );
    if (!modifiedCount) throw refuse();
    if (text) await applyText(session, s, s.text);
    tellStore(session, s, "suggestion.approved");
  });
}

/** Rejects it with the reason its store reads in My products. */
export async function rejectSuggestion(
  id: string,
  reason: string,
  by: Types.ObjectId | "auto",
): Promise<void> {
  const s = await suggestionOf(id);
  await inTransaction(async (session) => {
    const { modifiedCount } = await Suggestion.updateOne(
      { _id: s._id, status: "pending" },
      { $set: { status: "rejected", reason, decidedBy: by } },
      { session },
    );
    if (!modifiedCount) throw refuse();
    tellStore(session, s, "suggestion.rejected");
  });
}

/**
 * Undo of a decision: it waits again; an applied title or description goes
 * back to the text it replaced.
 * shortcut: the seller's notification stays, as for products (10C).
 */
export async function reopenSuggestion(id: string): Promise<void> {
  const s = await suggestionOf(id);
  if (s.status === "pending") throw refuse();
  await inTransaction(async (session) => {
    const { modifiedCount } = await Suggestion.updateOne(
      { _id: s._id, status: s.status },
      {
        $set: { status: "pending" },
        $unset: { reason: 1, decidedBy: 1, previous: 1 },
      },
      { session },
    );
    if (!modifiedCount) throw refuse();
    if (s.status === "approved" && s.previous !== undefined) {
      await applyText(session, s, s.previous);
    }
    tellStore(session, s);
  });
  await scheduleAuto("suggestion", s._id);
}
