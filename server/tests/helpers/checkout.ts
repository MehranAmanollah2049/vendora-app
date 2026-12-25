// What the checkout tests share: the demo data, two offers and a buyer.
import { randomUUID } from "node:crypto";

import type mongoose from "mongoose";
import request from "supertest";

import { buildDemoData } from "../../seed/demo.js";
import { createApp } from "../../src/app.js";
import { Address } from "../../src/modules/addresses/address.model.js";
import type { PublicCart } from "../../src/modules/cart/cart.types.js";
import { Offer } from "../../src/modules/catalog/offer.model.js";
import type { PublicOrder } from "../../src/modules/orders/order.types.js";
import { APP_ORIGIN } from "../setup.js";
import { cookieHeader, createUser, signIn, type Jar } from "./auth.js";

export const app = createApp();
export const data = buildDemoData({
  now: new Date(),
  adminEmail: "admin@admin.com",
  adminPasswordHash: "unused",
  demoPasswordHash: "unused",
});
export const vendora = data.stores.find((s) => s.isPlatform)!;
export const plain = data.offers.filter(
  (o) => o.status === "active" && o.stock > 10 && !o.salePrice,
);
/** One of Vendora's, and one of a seller's. */
export const a = plain.find((o) => o.storeId.equals(vendora._id))!;
export const b = plain.find(
  (o) => !o.storeId.equals(vendora._id) && !o.productId.equals(a.productId),
)!;

export const send = (
  jar: Jar,
  method: "post" | "put" | "patch" | "delete" | "get",
  path: string,
  body: object,
  headers: Record<string, string> = {},
) =>
  request(app)
    [method](`/api/v1${path}`)
    .set("Origin", APP_ORIGIN)
    .set("Cookie", cookieHeader(jar))
    .set("X-CSRF-Token", jar.csrf_token)
    .set(headers)
    .send(body);

/** Puts it in the cart and answers with the cart. */
export async function add(
  jar: Jar,
  offer: { _id: mongoose.Types.ObjectId },
  qty = 1,
) {
  const body = { offerId: offer._id.toHexString(), qty };
  const res = await send(jar, "post", "/cart/items", body).expect(200);
  return (res.body as { data: PublicCart }).data;
}

export const seen = (cart: PublicCart) => ({
  items: cart.shipments
    .flatMap((s) => s.lines)
    .filter((l) => l.stock > 0)
    .map(({ offerId, qty, price }) => ({ offerId, qty, price })),
  total: cart.totals.total,
});

export const place = {
  label: "Home",
  recipientName: "Test Person",
  phone: "+9647500000101",
  country: "IQ",
  city: "Erbil",
  line1: "60 Meter St",
  postalCode: "44001",
  location: { lat: 36.19, lng: 44.01 },
};
export async function buyer(email = "person@example.com") {
  const user = await createUser({ email });
  const address = await Address.create({ ...place, userId: user._id });
  return {
    user,
    jar: await signIn(app, email),
    addressId: address.id,
  };
}
export type Buyer = Awaited<ReturnType<typeof buyer>>;

export const pay = (
  { jar, addressId }: Pick<Buyer, "jar" | "addressId">,
  cart: PublicCart,
  { key = randomUUID() as string, ...more }: Record<string, unknown> = {},
) =>
  send(
    jar,
    "post",
    "/checkout",
    { addressId, paymentMethod: "gateway", ...seen(cart), ...more },
    { "Idempotency-Key": key as string },
  );
export const orderIn = (res: { body: unknown }) =>
  (res.body as { data: { order: PublicOrder } }).data.order;
export const held = async (offer: { _id: mongoose.Types.ObjectId }) =>
  (await Offer.findById(offer._id).lean())!.reserved;
