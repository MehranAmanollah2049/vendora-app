// The new product wizard's state and rules (PRD §4.1, §4.2, §12.7), kept
// apart from its screens so they can be tested.
import type { L10nValue } from "~/components/l10n-field";
import { moneyText, parseMoney } from "~/lib/money";
import { toAsciiDigits } from "~/lib/numbers";
import type {
  CategoryForm,
  EditableSubmission,
  NewProduct,
} from "~/modules/seller/types";

export const STEPS = 7;
/** A picked new color is `+name` among the color axis's picks. */
export const NEW = "+";

export type Draft = {
  /** A leaf's slug. */
  category: string | null;
  brand: string | null;
  title: L10nValue;
  description: L10nValue;
  /** Numbers as typed. */
  specs: Record<string, string | boolean | string[]>;
  /** Option values picked per axis, in the order picked. */
  picks: Record<string, string[]>;
  newColors: { name: string; hex: string }[];
  photos: string[];
  /** A photo per picked color, by its pick (`NEW` + name for a new one). */
  colorPhotos: Record<string, string>;
  /** Per variant key. */
  offers: Record<string, { price: string; stock: string }>;
  warranty: string;
  ships: string;
  different: boolean;
};

export const EMPTY_DRAFT: Draft = {
  category: null,
  brand: null,
  title: { en: "" },
  description: { en: "" },
  specs: {},
  picks: {},
  newColors: [],
  photos: [],
  colorPhotos: {},
  offers: {},
  warranty: "12",
  ships: "2",
  different: false,
};

type Spec = CategoryForm["specs"][number];

export const numberOf = (text: string) => Number(toAsciiDigits(text.trim()));

/** What's wrong with a spec's value, if anything. */
export function specProblem(
  spec: Spec,
  value: Draft["specs"][string] | undefined,
): "required" | "range" | undefined {
  const empty =
    value === undefined ||
    (typeof value === "string" && !value.trim()) ||
    (Array.isArray(value) && value.length === 0);
  if (empty)
    return spec.required && spec.type !== "boolean" ? "required" : undefined;
  if (spec.type !== "number") return undefined;
  const n = numberOf(value as string);
  return Number.isFinite(n) &&
    (spec.min === null || n >= spec.min) &&
    (spec.max === null || n <= spec.max)
    ? undefined
    : "range";
}

export type DraftVariant = {
  key: string;
  attrs: Record<string, string>;
  label: string;
  hex: string | null;
};

/** Every combination of the picked options (colors × sizes…), axes in the
 * category's order and options in the list's. */
export function variantsOf(
  form: CategoryForm | undefined,
  draft: Draft,
): DraftVariant[] {
  if (!form) return [];
  let all: DraftVariant[] = [{ key: "", attrs: {}, label: "", hex: null }];
  for (const axis of form.axes) {
    const picked = draft.picks[axis.key] ?? [];
    const options = [
      ...axis.options.filter((o) => picked.includes(o.value)),
      ...draft.newColors
        .filter((c) => axis.type === "color" && picked.includes(NEW + c.name))
        .map((c) => ({ value: NEW + c.name, label: c.name, hex: c.hex })),
    ];
    all = all.flatMap((v) =>
      options.map((o) => ({
        key: `${v.key}${v.key ? "|" : ""}${axis.key}=${o.value}`,
        attrs: { ...v.attrs, [axis.key]: o.value },
        label: v.label ? `${v.label} · ${o.label}` : o.label,
        hex: v.hex ?? o.hex,
      })),
    );
  }
  return form.axes.length ? all : [];
}

/** The picked colors, each needing its own photo (PRD §4.1.1). */
export function colorsOf(form: CategoryForm | undefined, draft: Draft) {
  const axis = form?.axes.find((a) => a.type === "color");
  if (!axis) return [];
  const picked = draft.picks[axis.key] ?? [];
  return [
    ...axis.options
      .filter((o) => picked.includes(o.value))
      .map((o) => ({ pick: o.value, name: o.label, hex: o.hex })),
    ...draft.newColors
      .filter((c) => picked.includes(NEW + c.name))
      .map((c) => ({ pick: NEW + c.name, name: c.name, hex: c.hex })),
  ];
}

const sentName = (pick: string) =>
  pick.startsWith(NEW) ? pick.slice(NEW.length) : pick;

export const offerProblems = (offer: Draft["offers"][string] | undefined) => ({
  price: !parseMoney(offer?.price ?? ""),
  stock: !/^\d+$/.test(toAsciiDigits((offer?.stock ?? "").trim())),
});

/** Why the step can't go on, as a message key (`seller.new.errors`). */
export function stepProblem(
  step: number,
  draft: Draft,
  form: CategoryForm | undefined,
  duplicates: number,
) {
  const variants = variantsOf(form, draft);
  switch (step) {
    case 1:
      return draft.category ? null : "pickCategory";
    case 2:
      return draft.title.en.trim().length < 3 ||
        !draft.brand ||
        form?.specs.some((s) => specProblem(s, draft.specs[s.key]))
        ? "fixFields"
        : null;
    case 3:
      return form?.axes.some((a) => !draft.picks[a.key]?.length)
        ? form.axes.length === 1 && form.axes[0]!.type === "color"
          ? "pickColor"
          : "pickEach"
        : null;
    case 4:
      return !draft.photos.length
        ? "addPhoto"
        : colorsOf(form, draft).some((c) => !draft.colorPhotos[c.pick])
          ? "addColorPhotos"
          : null;
    case 5:
      return draft.description.en.trim().length < 20 ? "describe" : null;
    case 6:
      return variants.some((v) =>
        Object.values(offerProblems(draft.offers[v.key])).some(Boolean),
      )
        ? "offerFields"
        : null;
    default:
      return duplicates && !draft.different ? "confirmDifferent" : null;
  }
}

const cleanL10n = (text: L10nValue) =>
  Object.fromEntries(
    Object.entries(text).flatMap(([l, v]) =>
      v?.trim() ? [[l, v.trim()]] : [],
    ),
  ) as NewProduct["title"];

/** The request body. */
export function toBody(form: CategoryForm, draft: Draft): NewProduct {
  const variants = variantsOf(form, draft);
  const specs: NewProduct["specs"] = {};
  for (const spec of form.specs) {
    const value = draft.specs[spec.key];
    if (spec.type === "boolean") specs[spec.key] = value === true;
    else if (specProblem(spec, value) === undefined && value !== undefined) {
      if (spec.type === "number") specs[spec.key] = numberOf(value as string);
      else if (
        typeof value === "string" ? value.trim() : (value as string[]).length
      ) {
        specs[spec.key] = typeof value === "string" ? value.trim() : value;
      }
    }
  }
  const used = new Set(variants.flatMap((v) => Object.values(v.attrs)));
  return {
    category: form.slug,
    brand: draft.brand!,
    title: cleanL10n(draft.title),
    description: cleanL10n(draft.description),
    images: draft.photos,
    specs,
    colors: draft.newColors.filter((c) => used.has(NEW + c.name)),
    colorImages: Object.fromEntries(
      colorsOf(form, draft).flatMap((c) =>
        draft.colorPhotos[c.pick]
          ? [[sentName(c.pick), draft.colorPhotos[c.pick]!]]
          : [],
      ),
    ),
    variants: variants.map((v) => ({
      attrs: Object.fromEntries(
        Object.entries(v.attrs).map(([k, value]) => [k, sentName(value)]),
      ),
      price: parseMoney(draft.offers[v.key]!.price)!,
      stock: numberOf(draft.offers[v.key]!.stock),
      warrantyMonths: Number(draft.warranty),
      shipsInDays: Number(draft.ships),
    })),
    ...(draft.different && { different: true }),
  };
}

/** The step a server field error belongs to. */
export function stepOfField(field: string): number {
  const head = field.split(".")[0]!;
  return (
    {
      category: 1,
      brand: 2,
      title: 2,
      specs: 2,
      colors: 3,
      variants: 3,
      images: 4,
      colorImages: 4,
      description: 5,
    }[head] ?? 7
  );
}

/** A sent submission back in the wizard ("Edit and send again"): the
 * inverse of `toBody` for the category's `form`. */
export function draftOf(sub: EditableSubmission, form: CategoryForm): Draft {
  const added = new Set(sub.colors.map((c) => c.name));
  const valueOf = (axis: CategoryForm["axes"][number], value: string) =>
    axis.type === "color" && added.has(value) ? NEW + value : value;
  const picks = Object.fromEntries(
    form.axes.map((axis) => [
      axis.key,
      [
        ...new Set(
          sub.variants.flatMap((v) =>
            v.attrs[axis.key] === undefined
              ? []
              : [valueOf(axis, v.attrs[axis.key]!)],
          ),
        ),
      ],
    ]),
  );
  const offers = Object.fromEntries(
    sub.variants.map((v) => [
      form.axes
        .map((axis) => `${axis.key}=${valueOf(axis, v.attrs[axis.key] ?? "")}`)
        .join("|"),
      { price: moneyText(v.price), stock: String(v.stock) },
    ]),
  );
  const first = sub.variants[0];
  return {
    category: sub.category,
    brand: sub.brand,
    title: sub.title,
    description: sub.description,
    specs: Object.fromEntries(
      Object.entries(sub.specs).map(([k, v]) => [
        k,
        typeof v === "number" ? String(v) : v,
      ]),
    ),
    picks,
    newColors: sub.colors,
    photos: sub.images,
    colorPhotos: Object.fromEntries(
      Object.entries(sub.colorImages).map(([name, url]) => [
        added.has(name) ? NEW + name : name,
        url,
      ]),
    ),
    offers,
    warranty: String(first?.warrantyMonths ?? EMPTY_DRAFT.warranty),
    ships: String(first?.shipsInDays ?? EMPTY_DRAFT.ships),
    different: false,
  };
}
