import { moneyText, parseMoney } from "~/lib/money";
import { toAsciiDigits } from "~/lib/numbers";
import type { OfferPatch, SellerOffer } from "~/modules/seller/types";

// An offer's form, shared by Sell a product (9B) and Edit offer (9D).

export const SALE_DAYS = [7, 14, 30];
export const DAY = 86_400_000;

export type Form = {
  price: string;
  sale: string;
  saleDays: string;
  stock: string;
  warranty: string;
  ships: string;
  note: string;
};

/** The running sale's end stays as it is. */
export const KEEP = "keep";

export const formOf = (o: SellerOffer): Form => ({
  price: moneyText(o.price),
  sale: moneyText(o.salePrice),
  saleDays: o.saleEndsAt ? KEEP : String(SALE_DAYS[0]),
  stock: String(o.stock),
  warranty: String(o.warrantyMonths),
  ships: String(o.shipsInDays),
  note: o.note ?? "",
});

/** Only what changed, so a stock the seller didn't touch never overwrites
 * a sale made meanwhile. */
export function patchOf(o: SellerOffer, f: Form, now: number): OfferPatch {
  const patch: OfferPatch = {};
  const price = parseMoney(f.price)!;
  if (price !== o.price) patch.price = price;
  const sale = f.sale === "" ? null : parseMoney(f.sale);
  if (sale === null) {
    if (o.salePrice !== null) patch.salePrice = null;
  } else if (sale !== o.salePrice || f.saleDays !== KEEP) {
    patch.salePrice = sale;
    if (f.saleDays !== KEEP) {
      patch.saleEndsAt = new Date(now + Number(f.saleDays) * DAY).toISOString();
    }
  }
  const stock = Number(toAsciiDigits(f.stock.trim()));
  if (stock !== o.stock) patch.stock = stock;
  if (Number(f.warranty) !== o.warrantyMonths) {
    patch.warrantyMonths = Number(f.warranty);
  }
  if (Number(f.ships) !== o.shipsInDays) patch.shipsInDays = Number(f.ships);
  const note = f.note.trim();
  if (note !== (o.note ?? "")) patch.note = note || null;
  return patch;
}
