import { trusted, type Types } from "mongoose";

import { afterCommit, inTransaction } from "../../lib/after-commit.js";
import {
  ConflictError,
  isDuplicateKeyError,
  NotFoundError,
  ValidationError,
} from "../../lib/errors.js";
import { localize, localizeDigits, type Locale } from "../../lib/locale.js";
import { wordPatterns } from "../../lib/search.js";
import { Brand } from "../catalog/brand.model.js";
import { Category } from "../catalog/category.model.js";
import { Offer } from "../catalog/offer.model.js";
import { recordPrices } from "../catalog/price-history.service.js";
import { withInherited } from "../catalog/product-detail.service.js";
import { refreshOfferStats } from "../catalog/product-stats.service.js";
import { Product } from "../catalog/product.model.js";
import type { ProductColor, ProductFields } from "../catalog/product.types.js";
import { Variant } from "../catalog/variant.model.js";
import { slugify } from "../requests/request.service.js";
import { Store } from "../stores/store.model.js";
import type {
  AddVariantInput,
  CatalogQuery,
  NewOffersInput,
} from "./seller.schemas.js";
import type { CatalogHit, SellProduct } from "./seller.types.js";

/** shortcut: the first 20 hits only, by sales; page them if sellers search
 * with words that match more. */
const HITS = 20;
/** The axis seller colors go on (PRD §4.1.1). */
const COLOR = "color";

type Head = Pick<
  ProductFields,
  "_id" | "slug" | "title" | "images" | "brandId" | "categoryId" | "stats"
>;

/** What a hit and the product's head share: title, photo, brand, category,
 * sellers and the lowest price now. */
export async function headsOf(products: Head[], locale: Locale) {
  const [brands, categories] = await Promise.all([
    Brand.find({
      _id: trusted({ $in: products.flatMap((p) => p.brandId ?? []) }),
    })
      .select("name")
      .lean(),
    Category.find({ _id: trusted({ $in: products.map((p) => p.categoryId) }) })
      .select("name")
      .lean(),
  ]);
  return (p: Head) => ({
    id: p._id.toHexString(),
    slug: p.slug,
    title: localize(p.title, locale),
    image: p.images[0]?.url ?? null,
    brand: ((b) => (b ? localize(b.name, locale) : null))(
      brands.find((b) => p.brandId && b._id.equals(p.brandId)),
    ),
    category: localize(
      categories.find((c) => c._id.equals(p.categoryId))?.name ?? { en: "" },
      locale,
    ),
    sellerCount: p.stats.sellerCount,
    fromPrice: p.stats.minPrice,
  });
}

/** "Sell this" search (PRD §4.1): approved products whose title, brand or
 * category have every word, best sellers first, with how many of their
 * variants the store already sells. */
export async function searchCatalog(
  storeId: Types.ObjectId,
  { q, category }: CatalogQuery,
  locale: Locale,
): Promise<CatalogHit[]> {
  let categoryIds: Types.ObjectId[] | undefined;
  if (category) {
    const top = await Category.findOne({ slug: category }).select("_id").lean();
    if (!top) return [];
    const below = await Category.find({ ancestors: top._id })
      .select("_id")
      .lean();
    categoryIds = [top._id, ...below.map((c) => c._id)];
  }
  const products = await Product.find({
    status: "approved",
    searchText: trusted({ $all: wordPatterns(q) }),
    ...(categoryIds && { categoryId: trusted({ $in: categoryIds }) }),
  })
    .select("slug title images brandId categoryId stats")
    .sort({ "stats.salesCount": -1, _id: 1 })
    .limit(HITS)
    .lean();
  const ids = products.map((p) => p._id);
  const [head, variants, mine] = await Promise.all([
    headsOf(products, locale),
    Variant.aggregate<{ _id: Types.ObjectId; n: number }>([
      { $match: { productId: trusted({ $in: ids }) } },
      { $group: { _id: "$productId", n: { $sum: 1 } } },
    ]),
    Offer.aggregate<{ _id: Types.ObjectId; n: number }>([
      { $match: { storeId, productId: trusted({ $in: ids }) } },
      { $group: { _id: "$productId", n: { $sum: 1 } } },
    ]),
  ]);
  const count = (of: typeof mine, id: Types.ObjectId) =>
    of.find((x) => x._id.equals(id))?.n ?? 0;
  return products.map((p) => ({
    ...head(p),
    variantCount: count(variants, p._id),
    mineCount: count(mine, p._id),
  }));
}

/** An approved product, else `404`. */
async function approved(productId: string) {
  const product = await Product.findOne({
    _id: productId,
    status: "approved",
  }).lean();
  if (!product) throw new NotFoundError("Product not found");
  return product;
}

/** Seller colors this store may use: the approved ones and its own. */
const colorsFor = (
  product: Pick<ProductFields, "colors">,
  storeId: Types.ObjectId,
) =>
  (product.colors ?? []).filter(
    (c) => c.status === "approved" || c.storeId.equals(storeId),
  );

/** Each axis with the options a variant may take: the category's, and for
 * the color axis the seller colors this store may use. */
async function axesOf(
  product: Pick<ProductFields, "categoryId" | "variantAxes" | "colors">,
  storeId: Types.ObjectId,
) {
  const category = await Category.findById(product.categoryId)
    .select("name slug ancestors attributes")
    .lean();
  const { defs } = await withInherited(category);
  const colors = colorsFor(product, storeId);
  return product.variantAxes.map((key) => {
    const def = defs.get(key);
    const isColor = key === COLOR;
    return {
      key,
      def,
      isColor,
      options: [
        ...(def?.options ?? []).map((o) => ({ ...o, pending: false })),
        ...(isColor
          ? colors.map((c) => ({ ...c, pending: c.status === "pending" }))
          : []),
      ],
    };
  });
}

/** The product a seller picked (PRD §12.7): its head, its axes and every
 * variant this store may sell, with the store's offer on it. Variants on
 * another store's color in review are left out. */
export async function sellProduct(
  storeId: Types.ObjectId,
  productId: string,
  locale: Locale,
): Promise<SellProduct> {
  const product = await approved(productId);
  const [head, axes, variants, offers] = await Promise.all([
    headsOf([product], locale),
    axesOf(product, storeId),
    Variant.find({ productId: product._id }).sort({ sku: 1 }).lean(),
    Offer.find({ storeId, productId: product._id }).lean(),
  ]);
  const optionOf = (key: string, value: string | undefined) =>
    axes.find((a) => a.key === key)?.options.find((o) => o.value === value);
  const usable = new Set(colorsFor(product, storeId).map((c) => c.value));
  const hidden = (product.colors ?? []).filter((c) => !usable.has(c.value));

  return {
    ...head(product),
    english: { title: product.title.en, description: product.description.en },
    axes: axes.map(({ key, def, isColor, options }) => ({
      key,
      name: def ? localize(def.name, locale) : key,
      type: isColor ? "color" : "select",
      options: options.map((o) => ({
        value: o.value,
        label: localizeDigits(localize(o.label, locale), locale),
        hex: o.hex ?? null,
        pending: o.pending,
      })),
    })),
    variants: variants
      .filter((v) => !hidden.some((c) => c.value === v.attrs[COLOR]))
      .map((v) => {
        const options = product.variantAxes.map((key) => ({
          key,
          option: optionOf(key, v.attrs[key]),
        }));
        const offer = offers.find((o) => o.variantId.equals(v._id));
        return {
          id: v._id.toHexString(),
          attrs: v.attrs,
          label: options
            .map(({ key, option }) =>
              option
                ? localizeDigits(localize(option.label, locale), locale)
                : v.attrs[key],
            )
            .join(" · "),
          hex: options.find((o) => o.option?.hex)?.option?.hex ?? null,
          pending: options.some((o) => o.option?.pending),
          offer: offer
            ? {
                id: offer._id.toHexString(),
                price: offer.price,
                stock: Math.max(0, offer.stock - offer.reserved),
                status: offer.status,
              }
            : null,
        };
      }),
  };
}

const sameName = (a: string, b: string) =>
  a.localeCompare(b, "en", { sensitivity: "accent" }) === 0;

/**
 * Adds a variant a seller wants to sell (PRD §4.2): `attrs` takes one
 * allowed option per axis. With `color`, a new seller color goes on the
 * product for that axis, in review until an admin approves it (Vendora's,
 * added by an admin, is approved at once). A color no variant has yet needs
 * its `image`, which joins the product's photos (PRD §4.1.1). Adding a
 * variant doesn't change the product, so it needs no approval itself.
 */
export async function addVariant(
  storeId: Types.ObjectId,
  productId: string,
  { attrs, color, image }: AddVariantInput,
): Promise<{ id: string }> {
  const product = await approved(productId);
  const axes = await axesOf(product, storeId);
  if (axes.length === 0) {
    throw new ConflictError("CONFLICT", "This product has no variants");
  }
  const colorAxis = axes.find((a) => a.isColor);
  let added: ProductColor | undefined;
  if (color) {
    if (!colorAxis) {
      throw new ValidationError({ color: "This product has no colors" });
    }
    const name = color.name.trim().replace(/\s+/g, " ");
    const value = slugify(name);
    const taken = [
      ...colorAxis.options,
      // Another store's color in review has the name too.
      ...(product.colors ?? []),
    ].find((o) => o.value === value || sameName(o.label.en, name))?.label.en;
    if (taken) {
      throw new ValidationError({ "color.name": `${taken} is taken` });
    }
    added = {
      value,
      label: { en: name },
      hex: color.hex.toUpperCase(),
      status: (await Store.exists({ _id: storeId, isPlatform: true }))
        ? "approved"
        : "pending",
      storeId,
    };
    attrs = { ...attrs, [colorAxis.key]: added.value };
  }

  const keys = Object.keys(attrs).sort();
  if (keys.join() !== [...product.variantAxes].sort().join()) {
    throw new ValidationError({
      attrs: `Choose one of each: ${product.variantAxes.join(", ")}`,
    });
  }
  for (const axis of axes) {
    if (axis.key === colorAxis?.key && added) continue;
    if (!axis.options.some((o) => o.value === attrs[axis.key])) {
      throw new ValidationError({ [`attrs.${axis.key}`]: "Not an option" });
    }
  }

  const colorValue = colorAxis && attrs[colorAxis.key];
  const sameColor =
    colorValue && !added
      ? await Variant.findOne({
          productId: product._id,
          [`attrs.${colorAxis.key}`]: colorValue,
        })
          .select("image")
          .lean()
      : null;
  const needsPhoto = Boolean(colorValue) && sameColor?.image == null;
  if (needsPhoto && !image) {
    throw new ValidationError({ image: "Add a photo of this color" });
  }

  return inTransaction(async (session) => {
    let photo = sameColor?.image ?? undefined;
    if (needsPhoto) {
      const at = product.images.findIndex((i) => i.url === image);
      if (at >= 0) photo = at;
      else {
        // The index the photo lands at, read in the transaction.
        const { images } = (await Product.findByIdAndUpdate(
          product._id,
          { $push: { images: { url: image } } },
          { session, new: true, projection: { images: 1 } },
        ).lean())!;
        photo = images.length - 1;
      }
    }
    if (added) {
      // Two stores naming a color at once: only one gets it.
      const { modifiedCount } = await Product.updateOne(
        { _id: product._id, "colors.value": trusted({ $ne: added.value }) },
        { $push: { colors: added } },
        { session },
      );
      if (!modifiedCount) {
        throw new ValidationError({ "color.name": "This color is taken" });
      }
    }
    const count = await Variant.countDocuments({
      productId: product._id,
    }).session(session);
    try {
      const [variant] = await Variant.create(
        [
          {
            productId: product._id,
            attrs,
            image: photo,
            sku: `VD-${product._id.toHexString().slice(-6).toUpperCase()}-${String(count + 1).padStart(2, "0")}`,
          },
        ],
        { session },
      );
      return { id: variant!._id.toHexString() };
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictError("CONFLICT", "This variant is already there");
      }
      throw error;
    }
  });
}

const DAY = 86_400_000;

/**
 * Publishes the store's offers on variants it doesn't sell yet (PRD §4.3),
 * all or none. An offer on a seller color in review waits as `pending`
 * until an admin approves the color; the rest go live at once.
 */
export async function createOffers(
  storeId: Types.ObjectId,
  { offers }: NewOffersInput,
): Promise<{ ids: string[] }> {
  const variants = await Variant.find({
    _id: trusted({ $in: offers.map((o) => o.variantId) }),
  }).lean();
  const products = await Product.find({
    _id: trusted({ $in: variants.map((v) => v.productId) }),
    status: "approved",
  })
    .select("colors")
    .lean();
  const now = new Date();

  const docs = offers.map((input, i) => {
    const variant = variants.find((v) => v._id.equals(input.variantId));
    const product =
      variant && products.find((p) => p._id.equals(variant.productId));
    if (!variant || !product) throw new NotFoundError("Variant not found");
    const color = (product.colors ?? []).find(
      (c) => c.value === variant.attrs[COLOR],
    );
    // Another store's color in review: not there for this one yet.
    if (color && !colorsFor({ colors: [color] }, storeId).length) {
      throw new NotFoundError("Variant not found");
    }
    if (input.saleEndsAt && input.saleEndsAt.getTime() <= now.getTime()) {
      throw new ValidationError({
        [`offers.${i}.saleEndsAt`]: "Pick a day after today",
      });
    }
    return {
      storeId,
      productId: product._id,
      variantId: variant._id,
      price: input.price,
      ...(input.salePrice !== undefined && {
        salePrice: input.salePrice,
        saleStartsAt: now,
        saleEndsAt: input.saleEndsAt ?? new Date(now.getTime() + 7 * DAY),
        saleSold: 0,
      }),
      stock: input.stock,
      warranty: { months: input.warrantyMonths },
      shipsInDays: input.shipsInDays,
      // shortcut: the note is kept as typed, under `en`; translate it
      // (PRD §4.20) when buyers ask for notes in their language.
      ...(input.note && { note: { en: input.note } }),
      status: color?.status === "pending" ? "pending" : "active",
    };
  });

  const productIds = [...new Set(docs.map((d) => d.productId.toHexString()))];
  return inTransaction(async (session) => {
    let created;
    try {
      created = await Offer.insertMany(docs, { session });
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictError("CONFLICT", "You already sell one of these");
      }
      throw error;
    }
    for (const id of productIds) {
      const productId = products.find((p) => p._id.toHexString() === id)!._id;
      await refreshOfferStats(productId, session);
      afterCommit(session, "record prices", () => recordPrices(productId));
    }
    return { ids: created.map((o) => o._id.toHexString()) };
  });
}
