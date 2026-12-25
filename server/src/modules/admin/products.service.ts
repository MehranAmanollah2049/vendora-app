// The catalog's review queue and products (PRD §4.1, §4.2, §12.8): admins
// approve or reject sellers' submissions and colors, hide products, edit
// them and merge duplicates.
import { trusted, Types, type ClientSession } from "mongoose";

import { afterCommit, inTransaction } from "../../lib/after-commit.js";
import { realtime } from "../../lib/drivers/realtime.js";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "../../lib/errors.js";
import { LOCALES, localize, type Locale } from "../../lib/locale.js";
import { searchTextOf, wordPatterns } from "../../lib/search.js";
import { scheduleAuto, waitingAt } from "../autoprocess/auto-schedule.js";
import { Brand } from "../catalog/brand.model.js";
import { Category } from "../catalog/category.model.js";
import { Offer } from "../catalog/offer.model.js";
import { recordPrices } from "../catalog/price-history.service.js";
import {
  publicSpec,
  withInherited,
} from "../catalog/product-detail.service.js";
import { refreshOfferStats } from "../catalog/product-stats.service.js";
import { Product } from "../catalog/product.model.js";
import type { ProductFields } from "../catalog/product.types.js";
import { Variant } from "../catalog/variant.model.js";
import { FavoriteList } from "../lists/list.model.js";
import { notify } from "../notifications/notification.service.js";
import { Question } from "../questions/question.model.js";
import { storeChannel } from "../realtime/realtime.service.js";
import { Review } from "../reviews/review.model.js";
import { refreshRatings } from "../reviews/review.service.js";
import { checkSpecs, findDuplicates } from "../seller/new-product.service.js";
import { headsOf } from "../seller/sell.service.js";
import { Store } from "../stores/store.model.js";
import { User } from "../users/user.model.js";
import type { ProductEditInput } from "./admin.schemas.js";
import type {
  AdminProduct,
  AdminProductRow,
  AdminProductTab,
} from "./admin.types.js";

export const ADMIN_PRODUCTS_PER_PAGE = 20;

/** What each tab holds. In review: submissions, and live products with a
 * seller color waiting (PRD §4.2). */
const TAB_FILTER: Record<AdminProductTab, Record<string, unknown>> = {
  pending: {
    $or: [
      { status: "pending" },
      { status: "approved", "colors.status": "pending" },
    ],
  },
  approved: { status: "approved" },
  rejected: { status: "rejected" },
  hidden: { status: "hidden" },
};
export const IN_REVIEW = TAB_FILTER.pending;

/** The search and the store that sent it (`admin`: an admin's own). */
export type ProductFilters = { q?: string; store?: string };

function filtersOf({ q, store }: ProductFilters): Record<string, unknown> {
  return {
    ...(q && { searchText: trusted({ $all: wordPatterns(q) }) }),
    ...(store === "admin" && { "createdBy.storeId": null }),
    ...(store &&
      store !== "admin" && {
        $and: [
          {
            $or: [
              { "createdBy.storeId": new Types.ObjectId(store) },
              { "colors.storeId": new Types.ObjectId(store) },
            ],
          },
        ],
      }),
  };
}

/** Each tab's count under the same search and store. */
const tabCounts = async (filters: Record<string, unknown>) =>
  Object.fromEntries(
    await Promise.all(
      Object.entries(TAB_FILTER).map(
        async ([tab, filter]) =>
          [
            tab,
            await Product.countDocuments({ ...filter, ...filters }),
          ] as const,
      ),
    ),
  ) as Record<AdminProductTab, number>;

/** Who sent it: the submitting store, or the store of a color in review. */
const senderOf = (p: Pick<ProductFields, "status" | "createdBy" | "colors">) =>
  p.status === "approved" && p.colors.some((c) => c.status === "pending")
    ? p.colors.find((c) => c.status === "pending")!.storeId
    : (p.createdBy.storeId ?? null);

async function storesOf(ids: (Types.ObjectId | null)[]) {
  const stores = await Store.find({
    _id: trusted({ $in: ids.filter(Boolean) }),
  })
    .select("name logo isPlatform ownerId")
    .lean();
  return (id: Types.ObjectId | null) => {
    const s = id && stores.find((x) => x._id.equals(id));
    return s
      ? {
          name: s.name,
          logo: s.logo ?? null,
          isPlatform: s.isPlatform,
          ownerId: s.ownerId,
        }
      : null;
  };
}

type ListedStatus = AdminProductRow["status"];

/** One tab's page: the queue oldest first, the rest newest first. `stores`:
 * the stores that sent products, for the filter. */
export async function listAdminProducts(
  tab: AdminProductTab,
  page: number,
  locale: Locale,
  filters: ProductFilters = {},
): Promise<{
  data: AdminProductRow[];
  total: number;
  counts: Record<AdminProductTab, number>;
  stores: { id: string; name: string }[];
}> {
  const order = tab === "pending" ? 1 : -1;
  const narrow = filtersOf(filters);
  const [products, counts, senders] = await Promise.all([
    Product.find({ ...TAB_FILTER[tab], ...narrow })
      .select(
        "slug title images brandId categoryId stats status rejectReason createdBy colors createdAt autoAt",
      )
      .sort({ createdAt: order, _id: order })
      .skip((page - 1) * ADMIN_PRODUCTS_PER_PAGE)
      .limit(ADMIN_PRODUCTS_PER_PAGE)
      .lean(),
    tabCounts(narrow),
    Product.distinct("createdBy.storeId", {
      "createdBy.storeId": trusted({ $ne: null }),
    }),
  ]);
  const stores = await Store.find({ _id: trusted({ $in: senders }) })
    .select("name")
    .sort({ name: 1 })
    .lean();
  const [head, store, offers] = await Promise.all([
    headsOf(products, locale),
    storesOf(products.map(senderOf)),
    Offer.aggregate<{ _id: Types.ObjectId; n: number }>([
      {
        $match: {
          status: "active",
          productId: trusted({ $in: products.map((p) => p._id) }),
        },
      },
      { $group: { _id: "$productId", n: { $sum: 1 } } },
    ]),
  ]);
  return {
    data: products.map((p) => {
      const { id, slug, title, image, brand, category } = head(p);
      const by = store(senderOf(p));
      return {
        id,
        slug,
        title,
        image,
        brand,
        category,
        status: p.status as ListedStatus,
        reason: p.status === "rejected" ? (p.rejectReason ?? null) : null,
        by: by && { name: by.name, logo: by.logo, isPlatform: by.isPlatform },
        newColors: p.colors.filter((c) => c.status === "pending").length,
        offerCount: offers.find((o) => o._id.equals(p._id))?.n ?? 0,
        createdAt: p.createdAt.toISOString(),
        autoAt: waitingAt(p),
      };
    }),
    total: counts[tab],
    counts,
    stores: stores.map((st) => ({ id: st._id.toHexString(), name: st.name })),
  };
}

async function productOf(id: string) {
  const product = await Product.findById(id).lean();
  if (!product) throw new NotFoundError("Product not found");
  return product;
}

/** The review page (PRD §12.8): the product as sent, its specs, colors and
 * description, its offers and the duplicate check. */
export async function getAdminProduct(
  id: string,
  locale: Locale,
): Promise<AdminProduct> {
  const product = await productOf(id);
  const [category, brand, variants, offers] = await Promise.all([
    Category.findById(product.categoryId)
      .select("name slug ancestors attributes")
      .lean(),
    product.brandId
      ? Brand.findById(product.brandId).select("name slug").lean()
      : null,
    Variant.find({ productId: product._id })
      .select("attrs image")
      .sort({ sku: 1 })
      .lean(),
    Offer.find({
      productId: product._id,
      status: trusted({ $in: ["active", "pending"] }),
    })
      .select("price stock storeId")
      .lean(),
  ]);
  if (!category) throw new NotFoundError("Category not found");
  const { path, defs } = await withInherited(category);
  const all = [...defs.values()];
  const by = await storesOf([senderOf(product)]).then((s) =>
    s(senderOf(product)),
  );
  const owner =
    by?.ownerId &&
    (await User.findById(by.ownerId).select("name avatarUrl").lean());
  const colorStores = await storesOf(product.colors.map((c) => c.storeId));
  const colorDef = defs.get("color");
  const used = [...new Set(variants.map((v) => v.attrs.color ?? ""))].filter(
    Boolean,
  );
  const colorImages = Object.fromEntries(
    used.flatMap((value) => {
      const v = variants.find(
        (x) => x.attrs.color === value && x.image != null,
      );
      const url = v && product.images[v.image!]?.url;
      return url ? [[value, url]] : [];
    }),
  );
  const head = await headsOf([product], locale);
  const brandSlug = brand?.slug ?? null;
  const name = (text: Parameters<typeof localize>[0]) => localize(text, locale);
  const duplicates = brand
    ? await findDuplicates(
        {
          title: product.title,
          specs: product.specs,
          except: product._id,
        },
        product.categoryId,
        { _id: product.brandId!, name: brand.name },
        all,
        locale,
      )
    : [];
  return {
    ...head(product),
    status: product.status,
    autoAt: waitingAt(product),
    reason:
      product.status === "rejected" ? (product.rejectReason ?? null) : null,
    category: path.map((c) => name(c.name)),
    images: product.images.map((i) => i.url),
    by: by && {
      name: by.name,
      logo: by.logo,
      isPlatform: by.isPlatform,
      owner: owner
        ? { name: owner.name, avatarUrl: owner.avatarUrl ?? null }
        : null,
    },
    specs: all
      .filter((d) => !d.isVariant)
      .map((d) =>
        product.specs[d.key] === undefined
          ? { key: d.key, name: name(d.name), type: "missing" as const }
          : publicSpec(d, product.specs[d.key]!, locale),
      ),
    colors: used.map((value) => {
      const own = product.colors.find((c) => c.value === value);
      const option = colorDef?.options?.find((o) => o.value === value);
      return {
        value,
        label: own ? name(own.label) : option ? name(option.label) : value,
        hex: own?.hex ?? option?.hex ?? null,
        status: own?.status ?? "approved",
        store: own ? (colorStores(own.storeId)?.name ?? null) : null,
        image: colorImages[value] ?? null,
      };
    }),
    description: name(product.description),
    languages: LOCALES.filter(
      (l) => product.title[l] && product.description[l],
    ),
    newColors: product.colors.filter((c) => c.status === "pending").length,
    offerCount: offers.length,
    offers: {
      variants: variants.length,
      price: offers.length ? Math.min(...offers.map((o) => o.price)) : null,
      stock: offers.reduce((sum, o) => sum + o.stock, 0),
    },
    duplicates,
    variants: variants.map((v) => {
      const options = product.variantAxes.map((key) => {
        const value = v.attrs[key] ?? "";
        const option =
          defs.get(key)?.options?.find((o) => o.value === value) ??
          product.colors.find((c) => c.value === value);
        return { label: option ? name(option.label) : value, hex: option?.hex };
      });
      return {
        attrs: v.attrs,
        label: options.map((o) => o.label).join(" · "),
        hex: options.find((o) => o.hex)?.hex ?? null,
      };
    }),
    editable: {
      brand: brandSlug,
      title: product.title,
      description: product.description,
      images: product.images.map((i) => i.url),
      colorImages,
      specs: product.specs,
      category: category.slug,
    },
    createdAt: product.createdAt.toISOString(),
  };
}

const refuse = () =>
  new ConflictError("INVALID_TRANSITION", "This product changed meanwhile");

/** Tells the store that sent it: My products and its badge refresh, and its
 * owner hears the decision. */
function tellStore(
  session: ClientSession,
  product: Pick<ProductFields, "title" | "createdBy">,
  type?: "product.approved" | "product.rejected",
) {
  const { storeId, userId } = product.createdBy;
  if (!storeId) return;
  afterCommit(session, "product decided", async () => {
    await realtime().publish(storeChannel(storeId), "product.updated", {});
    if (type) {
      await notify(userId, {
        category: "seller",
        type,
        params: { product: product.title.en },
        link: "/seller/products",
      });
    }
  });
}

/** Offers that were waiting for it go live, and the product's stats and
 * price history follow. */
async function goLive(
  session: ClientSession,
  productId: Types.ObjectId,
  filter: Record<string, unknown> = {},
) {
  await Offer.updateMany(
    { productId, status: "pending", ...filter },
    { $set: { status: "active" } },
    { session },
  );
  // A suspended store's stay off the storefront until it is active (10K).
  const held = await Store.distinct("_id", { status: "suspended" }).session(
    session,
  );
  await Offer.updateMany(
    { productId, status: "active", storeId: trusted({ $in: held }) },
    { $set: { status: "suspended" } },
    { session },
  );
  await refreshOfferStats(productId, session);
  afterCommit(session, "price history", () => recordPrices(productId));
}

/**
 * Approves a submission (PRD §4.1 step 3): it goes live with the store's
 * offers on it; its new colors came in approved with it. Auto-process calls
 * it too (11A).
 */
export async function approveProduct(id: string): Promise<void> {
  const product = await productOf(id);
  await inTransaction(async (session) => {
    const { modifiedCount } = await Product.updateOne(
      { _id: product._id, status: "pending" },
      { $set: { status: "approved" }, $unset: { rejectReason: 1 } },
      { session },
    );
    if (!modifiedCount) throw refuse();
    await goLive(session, product._id);
    tellStore(session, product, "product.approved");
  });
}

/** Rejects a submission with the reason its store sees in My products; its
 * offers keep waiting, so the store can edit and send it again (9E). */
export async function rejectProduct(id: string, reason: string): Promise<void> {
  const product = await productOf(id);
  await inTransaction(async (session) => {
    const { modifiedCount } = await Product.updateOne(
      { _id: product._id, status: "pending" },
      { $set: { status: "rejected", rejectReason: reason } },
      { session },
    );
    if (!modifiedCount) throw refuse();
    tellStore(session, product, "product.rejected");
  });
}

/**
 * "Undo" of a decision: an approved or rejected product goes back to review.
 * An approved one's offers from the store that sent it wait again.
 * shortcut: the seller's "approved" or "rejected" notification stays; send a
 * correction if undos turn out common.
 */
export async function reopenProduct(id: string): Promise<void> {
  const product = await productOf(id);
  if (product.status !== "approved" && product.status !== "rejected") {
    throw refuse();
  }
  await inTransaction(async (session) => {
    const { modifiedCount } = await Product.updateOne(
      { _id: product._id, status: product.status },
      { $set: { status: "pending" }, $unset: { rejectReason: 1 } },
      { session },
    );
    if (!modifiedCount) throw refuse();
    const { storeId } = product.createdBy;
    if (product.status === "approved" && storeId) {
      await Offer.updateMany(
        { productId: product._id, storeId, status: "active" },
        { $set: { status: "pending" } },
        { session },
      );
      await refreshOfferStats(product._id, session);
    }
    tellStore(session, product);
  });
  await scheduleAuto("product", product._id);
}

/** Hides a live product from the store, or shows it again. */
export async function setHidden(id: string, hidden: boolean): Promise<void> {
  const product = await productOf(id);
  const [from, to] = hidden
    ? (["approved", "hidden"] as const)
    : (["hidden", "approved"] as const);
  const { modifiedCount } = await Product.updateOne(
    { _id: product._id, status: from },
    { $set: { status: to } },
  );
  if (!modifiedCount) throw refuse();
}

/**
 * Decides a seller color (PRD §4.2). Approved: buyers see it, and the
 * offers on it go live. Rejected: the color leaves the product with its
 * variants and their offers.
 */
export async function decideColor(
  id: string,
  value: string,
  approve: boolean,
): Promise<void> {
  const product = await productOf(id);
  const color = product.colors.find(
    (c) => c.value === value && c.status === "pending",
  );
  if (!color) throw new NotFoundError("Color not found");
  await inTransaction(async (session) => {
    const waiting = { _id: product._id, "colors.value": value };
    const { modifiedCount } = await Product.updateOne(
      { ...waiting, "colors.status": "pending" },
      approve
        ? { $set: { "colors.$[c].status": "approved" } }
        : { $pull: { colors: { value } } },
      { session, arrayFilters: approve ? [{ "c.value": value }] : undefined },
    );
    if (!modifiedCount) throw refuse();
    const variants = await Variant.find({
      productId: product._id,
      "attrs.color": value,
    })
      .select("_id")
      .session(session)
      .lean();
    const onIt = { variantId: trusted({ $in: variants.map((v) => v._id) }) };
    if (approve) {
      await goLive(session, product._id, onIt);
    } else {
      await Offer.deleteMany({ productId: product._id, ...onIt }, { session });
      await Variant.deleteMany(
        { _id: trusted({ $in: variants.map((v) => v._id) }) },
        { session },
      );
      await refreshOfferStats(product._id, session);
    }
    afterCommit(session, "color decided", () =>
      realtime().publish(storeChannel(color.storeId), "product.updated", {}),
    );
  });
}

/** "Undo" of a color's approval: it waits again, with the store's offers
 * on it. */
export async function reopenColor(id: string, value: string): Promise<void> {
  const product = await productOf(id);
  const color = product.colors.find(
    (c) => c.value === value && c.status === "approved",
  );
  if (!color) throw new NotFoundError("Color not found");
  await inTransaction(async (session) => {
    const { modifiedCount } = await Product.updateOne(
      { _id: product._id, "colors.value": value },
      { $set: { "colors.$[c].status": "pending" } },
      { session, arrayFilters: [{ "c.value": value, "c.status": "approved" }] },
    );
    if (!modifiedCount) throw refuse();
    const variants = await Variant.find({
      productId: product._id,
      "attrs.color": value,
    })
      .select("_id")
      .session(session)
      .lean();
    await Offer.updateMany(
      {
        productId: product._id,
        storeId: color.storeId,
        status: "active",
        variantId: trusted({ $in: variants.map((v) => v._id) }),
      },
      { $set: { status: "pending" } },
      { session },
    );
    await refreshOfferStats(product._id, session);
    afterCommit(session, "color reopened", () =>
      realtime().publish(storeChannel(color.storeId), "product.updated", {}),
    );
  });
}

/**
 * An admin's edit (PRD §4.1): brand, title, description, photos and specs,
 * checked as a submission's. The category and the variants stay: they hold
 * the offers.
 */
export async function editProduct(
  id: string,
  input: ProductEditInput,
): Promise<void> {
  const product = await productOf(id);
  if (product.status === "merged") throw refuse();
  const category = await Category.findById(product.categoryId)
    .select("name slug ancestors attributes")
    .lean();
  if (!category) throw new NotFoundError("Category not found");
  const [{ path, defs }, brand] = await Promise.all([
    withInherited(category),
    Brand.findOne({ slug: input.brand, isActive: true }).select("name").lean(),
  ]);
  const variants = await Variant.find({ productId: product._id })
    .select("attrs image")
    .lean();
  // Each color's photo (PRD §4.1.1): the one sent, or the one it has.
  const photoOf = new Map<string, string>();
  for (const v of variants) {
    const url = v.image == null ? undefined : product.images[v.image]?.url;
    if (v.attrs.color && url) photoOf.set(v.attrs.color, url);
  }
  const errors: Record<string, string> = {
    ...(brand ? {} : { brand: "Pick a brand from the list" }),
    ...checkSpecs(input.specs, [...defs.values()]),
  };
  for (const [color, url] of Object.entries(input.colorImages)) {
    if (variants.some((v) => v.attrs.color === color)) photoOf.set(color, url);
    else errors[`colorImages.${color}`] = "No variant has this color";
  }
  if (!brand || Object.keys(errors).length) throw new ValidationError(errors);
  const images = [...input.images];
  for (const url of photoOf.values())
    if (!images.includes(url)) images.push(url);
  const clean = (text: Record<string, string | undefined>) =>
    Object.fromEntries(
      Object.entries(text).filter(([, v]) => v),
    ) as ProductFields["title"];
  const title = clean(input.title);
  await inTransaction(async (session) => {
    await Product.updateOne(
      { _id: product._id },
      {
        $set: {
          brandId: brand._id,
          title,
          description: clean(input.description),
          images: images.map((url) => ({ url })),
          specs: input.specs,
          searchText: searchTextOf(
            [title, brand.name, ...path.map((c) => c.name)].flatMap((t) =>
              Object.values(t),
            ),
          ),
        },
      },
      { session },
    );
    const moved = variants.filter(
      (v) => v.attrs.color && photoOf.has(v.attrs.color),
    );
    if (moved.length) {
      await Variant.bulkWrite(
        moved.map((v) => ({
          updateOne: {
            filter: { _id: v._id },
            update: {
              $set: { image: images.indexOf(photoOf.get(v.attrs.color!)!) },
            },
          },
        })),
        { session },
      );
    }
  });
}

const attrsKey = (attrs: Record<string, string>, axes: string[]) =>
  JSON.stringify(axes.map((a) => attrs[a]));

/**
 * `merge A → B` (PRD §4.1): A's variants map to B's by equal attrs (missing
 * ones are made on B, with A's seller colors), A's offers move to B (when a
 * store sells the target variant already, the higher stock stays on it and
 * the other is paused on A), reviews, questions and favorites move, B's
 * stats are counted again, and A answers with B from now on (308).
 */
export async function mergeProduct(id: string, intoId: string): Promise<void> {
  if (id === intoId)
    throw new ValidationError({ intoId: "Pick another product" });
  const [a, b] = await Promise.all([productOf(id), productOf(intoId)]);
  if (a.status === "merged") throw refuse();
  if (b.status !== "approved") {
    throw new ValidationError({ intoId: "Pick a live product" });
  }
  const axes = [...b.variantAxes].sort();
  if ([...a.variantAxes].sort().join() !== axes.join()) {
    throw new ConflictError(
      "CONFLICT",
      "These products have different variants",
    );
  }
  await inTransaction(async (session) => {
    const { modifiedCount } = await Product.updateOne(
      { _id: a._id, status: a.status },
      { $set: { status: "merged", mergedInto: b._id } },
      { session },
    );
    if (!modifiedCount) throw refuse();

    const variantsOf = (p: typeof a) =>
      Variant.find({ productId: p._id }).session(session).lean();
    const [aVariants, bVariants] = await Promise.all([
      variantsOf(a),
      variantsOf(b),
    ]);
    // A's seller colors B lacks come along.
    const missingColors = a.colors.filter(
      (c) => !b.colors.some((x) => x.value === c.value),
    );
    if (missingColors.length) {
      await Product.updateOne(
        { _id: b._id },
        { $push: { colors: { $each: missingColors } } },
        { session },
      );
    }
    const pendingColors = new Set(
      [...b.colors, ...missingColors]
        .filter((c) => c.status === "pending")
        .map((c) => c.value),
    );
    const target = new Map(
      bVariants.map((v) => [attrsKey(v.attrs, axes), v._id]),
    );
    let made = bVariants.length;
    const sku = () =>
      `VD-${b._id.toHexString().slice(-6).toUpperCase()}-${String(++made).padStart(2, "0")}`;
    // A made variant shows its color's photo: B's own, or A's, added to B.
    const bImages = b.images.map((i) => i.url);
    const photoOnB = async (v: (typeof aVariants)[number]) => {
      const same = bVariants.find(
        (x) => x.attrs.color === v.attrs.color && x.image != null,
      );
      if (!v.attrs.color || same) return same?.image ?? undefined;
      const url = v.image == null ? undefined : a.images[v.image]?.url;
      if (!url) return undefined;
      if (!bImages.includes(url)) {
        bImages.push(url);
        await Product.updateOne(
          { _id: b._id },
          { $push: { images: { url } } },
          { session },
        );
      }
      return bImages.indexOf(url);
    };
    const targetOf = new Map<string, { id: Types.ObjectId; live: boolean }>();
    for (const v of aVariants) {
      const key = attrsKey(v.attrs, axes);
      let into = target.get(key);
      if (!into) {
        const [created] = await Variant.create(
          [
            {
              productId: b._id,
              attrs: v.attrs,
              image: await photoOnB(v),
              sku: sku(),
            },
          ],
          { session },
        );
        into = created!._id;
        target.set(key, into);
      }
      targetOf.set(String(v._id), {
        id: into,
        live: !pendingColors.has(v.attrs.color ?? ""),
      });
    }

    const offers = await Offer.find({ productId: a._id })
      .session(session)
      .lean();
    for (const offer of offers) {
      const to = targetOf.get(String(offer.variantId));
      if (!to) continue;
      // A waiting submission's offers join a live product.
      const status =
        offer.status === "pending" && to.live ? "active" : offer.status;
      const taken = await Offer.findOne({
        storeId: offer.storeId,
        variantId: to.id,
      })
        .session(session)
        .lean();
      if (!taken) {
        await Offer.updateOne(
          { _id: offer._id },
          { $set: { productId: b._id, variantId: to.id, status } },
          { session },
        );
      } else if (offer.stock > taken.stock) {
        // Swap them: one store holds one offer per variant.
        await Offer.updateOne(
          { _id: offer._id },
          { $set: { variantId: new Types.ObjectId() } },
          { session },
        );
        await Offer.updateOne(
          { _id: taken._id },
          {
            $set: {
              productId: a._id,
              variantId: offer.variantId,
              status: "paused",
            },
          },
          { session },
        );
        await Offer.updateOne(
          { _id: offer._id },
          { $set: { productId: b._id, variantId: to.id, status } },
          { session },
        );
      } else {
        await Offer.updateOne(
          { _id: offer._id },
          { $set: { status: "paused" } },
          { session },
        );
      }
    }

    // One review per person and product: B's stays.
    const reviewedB = await Review.distinct("userId", {
      productId: b._id,
    }).session(session);
    await Review.updateMany(
      { productId: a._id, userId: trusted({ $nin: reviewedB }) },
      { $set: { productId: b._id } },
      { session },
    );
    await Question.updateMany(
      { productId: a._id },
      { $set: { productId: b._id } },
      { session },
    );
    const lists = await FavoriteList.find({ "items.productId": a._id })
      .session(session)
      .lean();
    for (const list of lists) {
      const seen = new Set<string>();
      const items = list.items
        .map((i) =>
          i.productId.equals(a._id) ? { ...i, productId: b._id } : i,
        )
        .filter((i) => {
          const key = String(i.productId);
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
      await FavoriteList.updateOne(
        { _id: list._id },
        { $set: { items } },
        { session },
      );
    }

    await Product.updateOne(
      { _id: b._id },
      {
        $inc: {
          "stats.salesCount": a.stats.salesCount,
          "stats.sales30d": a.stats.sales30d,
          "stats.viewCount": a.stats.viewCount,
        },
      },
      { session },
    );
    await refreshOfferStats(a._id, session);
    await refreshOfferStats(b._id, session);
    await refreshRatings({ productId: b._id, storeId: undefined }, session);
    afterCommit(session, "price history", () => recordPrices(b._id));
    tellStore(session, a);
  });
}
