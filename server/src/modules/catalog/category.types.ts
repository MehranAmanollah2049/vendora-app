import type { Types } from "mongoose";

import type { L10n } from "../../lib/locale.js";

export const ATTRIBUTE_TYPES = [
  "text",
  "number",
  "select",
  "multiselect",
  "boolean",
  "color",
] as const;

/** PRD §3.3, AttributeDef. */
export type AttributeDef = {
  key: string;
  name: L10n;
  group: L10n;
  type: (typeof ATTRIBUTE_TYPES)[number];
  unit?: string;
  min?: number;
  max?: number;
  options?: { value: string; label: L10n; hex?: string }[];
  isRequired: boolean;
  isFilterable: boolean;
  isVariant: boolean;
  isIdentity: boolean;
  better: "higher" | "lower" | null;
};

/** PRD §3.3. */
export type CategoryFields = {
  _id: Types.ObjectId;
  name: L10n;
  shortName?: L10n;
  slug: string;
  parentId: Types.ObjectId | null;
  ancestors: Types.ObjectId[];
  icon?: string;
  image?: string;
  attributes: AttributeDef[];
  order: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
};

/** PRD §3.4. */
export type BrandFields = {
  _id: Types.ObjectId;
  name: L10n;
  slug: string;
  logo?: string;
  description?: L10n;
  categoryIds: Types.ObjectId[];
  isActive: boolean;
  featuredOrder?: number;
  createdAt: Date;
  updatedAt: Date;
};

/** The `Category` shape the API returns (PRD §7.3), in one language. */
export type PublicCategory = {
  slug: string;
  name: string;
  shortName: string;
  icon: string | null;
  /** Its own photo, or its newest product's. */
  image: string | null;
  /** Approved products with an active offer, here and below. */
  productCount: number;
  children: PublicCategory[];
};

/** A top category also says what its menu shows. */
export type PublicTopCategory = PublicCategory & {
  /** Percent off in the biggest sale running now; 0 without one. */
  maxDiscount: number;
  brands: { slug: string; name: string }[];
};
