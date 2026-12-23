import type { ImageValue } from "~/components/image-upload";
import type { L10nValue } from "~/components/l10n-field";
import { sellerSchema } from "~/modules/requests/schemas";
import type { StorePatch, StoreSettings } from "~/modules/seller/types";

/** The store settings form (PRD §12.7). */
export type StoreForm = {
  name: string;
  logo: ImageValue | null;
  description: L10nValue;
  businessType: StoreSettings["businessType"];
  returnDays: StoreSettings["returnDays"];
  email: string;
  phone: string;
  country: string;
  city: string;
  line1: string;
};

export type StoreField = Exclude<
  keyof StoreForm,
  "logo" | "returnDays" | "businessType"
>;

export const formOf = (s: StoreSettings): StoreForm => ({
  name: s.name,
  logo: s.logo ? { url: s.logo } : null,
  description: s.description ?? { en: "" },
  businessType: s.businessType,
  returnDays: s.returnDays,
  ...s.contact,
  ...s.address,
});

/** Trimmed, empty translations left out, as the server keeps it. */
const cleanL10n = (value: L10nValue): L10nValue =>
  Object.fromEntries(
    Object.entries(value)
      .map(([l, text]) => [l, text?.trim() ?? ""])
      .filter(([l, text]) => l === "en" || text),
  ) as L10nValue;

const same = (a: object, b: object) => JSON.stringify(a) === JSON.stringify(b);

/** What changed, as `PATCH /seller/store` takes it; `{}` when nothing did. */
export function patchOf(
  saved: StoreSettings,
  form: StoreForm,
): StorePatch & { logoFile?: File } {
  const patch: StorePatch & { logoFile?: File } = {};
  const name = form.name.trim();
  if (name !== saved.name) patch.name = name;
  if (form.logo?.url !== (saved.logo ?? undefined)) {
    if (form.logo?.file) patch.logoFile = form.logo.file;
    else patch.logo = null;
  }
  const description = cleanL10n(form.description);
  if (!same(description, cleanL10n(saved.description ?? { en: "" })))
    patch.description = description;
  if (form.businessType !== saved.businessType)
    patch.businessType = form.businessType;
  if (form.returnDays !== saved.returnDays) patch.returnDays = form.returnDays;
  const contact = { email: form.email.trim(), phone: form.phone.trim() };
  if (!same(contact, saved.contact)) patch.contact = contact;
  const address = {
    country: form.country,
    city: form.city.trim(),
    line1: form.line1.trim(),
  };
  if (!same(address, saved.address)) patch.address = address;
  return patch;
}

/** The fields of `patch` that the server would refuse. */
export function problems(patch: StorePatch): StoreField[] {
  const s = sellerSchema.shape;
  const bad: StoreField[] = [];
  if (patch.name !== undefined && !s.storeName.safeParse(patch.name).success)
    bad.push("name");
  if (patch.description && patch.description.en.length < 20)
    bad.push("description");
  if (patch.contact) {
    if (!s.email.safeParse(patch.contact.email).success) bad.push("email");
    if (!s.phone.safeParse(patch.contact.phone).success) bad.push("phone");
  }
  if (patch.address) {
    if (!patch.address.country) bad.push("country");
    if (!patch.address.city) bad.push("city");
    if (!patch.address.line1) bad.push("line1");
  }
  return bad;
}

/** The phone as the server takes it (+964…), once it is valid. */
export const withE164 = <T extends StorePatch>(patch: T): T =>
  patch.contact
    ? {
        ...patch,
        contact: {
          ...patch.contact,
          phone: sellerSchema.shape.phone.parse(patch.contact.phone),
        },
      }
    : patch;

/** Where the server's field errors show. */
export const FIELD_OF: Record<string, StoreField> = {
  name: "name",
  "description.en": "description",
  "contact.email": "email",
  "contact.phone": "phone",
  "address.country": "country",
  "address.city": "city",
  "address.line1": "line1",
};
