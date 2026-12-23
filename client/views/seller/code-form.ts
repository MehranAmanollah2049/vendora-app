import { moneyText, parseMoney } from "~/lib/money";
import { toAsciiDigits } from "~/lib/numbers";
import type { CodeInput, ScopeItem, SellerCode } from "~/modules/seller/types";

// The discount code form (board `SellerCodes` → New code / ⋯ → Edit).

export const DAY = 86_400_000;
/** Starts and ends offered, in days from today. */
export const START_DAYS = [0, 1, 2, 3, 7, 14, 30];
export const END_DAYS = [1, 3, 7, 14, 30, 60, 90];
const CODE = /^[A-Z0-9-]{4,20}$/;

export type CodeForm = {
  code: string;
  type: SellerCode["type"];
  value: string;
  max: string;
  min: string;
  startsAt: string;
  endsAt: string;
  total: string;
  perUser: string;
  categories: ScopeItem[];
  brands: ScopeItem[];
  announce: boolean;
};

/** Midnight `days` from `now`, in the seller's time zone. */
export const startOfDay = (now: number, days: number) => {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d.toISOString();
};
/** The last moment of the day `days` from `now`. */
export const endOfDay = (now: number, days: number) =>
  new Date(Date.parse(startOfDay(now, days + 1)) - 1).toISOString();

export const formOf = (c: SellerCode | null, now: number): CodeForm =>
  c
    ? {
        code: c.code,
        type: c.type,
        value: c.type === "fixed" ? moneyText(c.value) : String(c.value),
        max: moneyText(c.maxDiscount),
        min: c.minSubtotal ? moneyText(c.minSubtotal) : "",
        startsAt: c.startsAt,
        endsAt: c.endsAt,
        total: c.totalLimit ? String(c.totalLimit) : "",
        perUser: String(c.perUserLimit),
        categories: c.scope.categories,
        brands: c.scope.brands,
        announce: false,
      }
    : {
        code: "",
        type: "percent",
        value: "",
        max: "",
        min: "",
        startsAt: startOfDay(now, 0),
        endsAt: endOfDay(now, 30),
        total: "",
        perUser: "1",
        categories: [],
        brands: [],
        announce: false,
      };

const count = (text: string) => {
  const clean = toAsciiDigits(text.trim());
  return /^[1-9]\d*$/.test(clean) ? Number(clean) : null;
};

/** The message key of each field's problem, if it has one. */
export function problems(f: CodeForm) {
  const value = f.type === "percent" ? count(f.value) : parseMoney(f.value);
  return {
    code: CODE.test(f.code) ? undefined : ("badCode" as const),
    value:
      value === null || value < 1 || (f.type === "percent" && value > 90)
        ? f.type === "percent"
          ? ("badPercent" as const)
          : ("badAmount" as const)
        : undefined,
    max:
      f.type === "percent" && f.max && !parseMoney(f.max)
        ? ("badAmount" as const)
        : undefined,
    min:
      f.min && parseMoney(f.min) === null ? ("badAmount" as const) : undefined,
    endsAt: f.endsAt > f.startsAt ? undefined : ("badEnd" as const),
    total:
      f.total && count(f.total) === null ? ("badCount" as const) : undefined,
    perUser: count(f.perUser) === null ? ("badCount" as const) : undefined,
  };
}

/** The body to send; call it only once `problems` finds none. */
export function inputOf(f: CodeForm): CodeInput {
  return {
    code: f.code,
    type: f.type,
    value: f.type === "percent" ? count(f.value)! : parseMoney(f.value)!,
    maxDiscount: f.type === "percent" && f.max ? parseMoney(f.max) : null,
    minSubtotal: f.min ? parseMoney(f.min)! : 0,
    startsAt: f.startsAt,
    endsAt: f.endsAt,
    totalLimit: f.total ? count(f.total) : null,
    perUserLimit: count(f.perUser)!,
    scope: {
      categoryIds: f.categories.map((c) => c.id),
      brandIds: f.brands.map((b) => b.id),
    },
    ...(f.announce && { announce: true as const }),
  };
}

/** "Make one": the store's name in capitals and two digits, "MORGAN42". */
export function makeCode(storeName: string | undefined, random = Math.random) {
  const letters = (storeName ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 12);
  return `${letters.length >= 2 ? letters : "SAVE"}${10 + Math.floor(random() * 90)}`;
}
