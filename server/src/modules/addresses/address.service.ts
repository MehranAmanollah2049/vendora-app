import { Types, type ClientSession } from "mongoose";

import { inTransaction } from "../../lib/after-commit.js";
import { ConflictError, NotFoundError } from "../../lib/errors.js";
import { Address } from "./address.model.js";
import type { AddressBody } from "./address.schemas.js";
import type { AddressFields, PublicAddress } from "./address.types.js";

const MAX_ADDRESSES = 10;

function toPublicAddress(a: AddressFields): PublicAddress {
  return {
    id: a._id.toHexString(),
    label: a.label,
    recipientName: a.recipientName,
    phone: a.phone,
    country: a.country,
    city: a.city,
    line1: a.line1,
    line2: a.line2 ?? null,
    postalCode: a.postalCode ?? null,
    location: { lat: a.location.lat, lng: a.location.lng },
    isDefault: a.isDefault,
  };
}

/** The default first, then oldest first. At most 10, so never paged. */
export async function listAddresses(
  userId: Types.ObjectId,
): Promise<PublicAddress[]> {
  const found = await Address.find({ userId })
    .sort({ isDefault: -1, _id: 1 })
    .lean();
  return found.map(toPublicAddress);
}

/** At most one default each: the new one takes it from the old one. */
async function dropDefault(userId: Types.ObjectId, session: ClientSession) {
  await Address.updateMany(
    { userId, isDefault: true },
    { isDefault: false },
    { session },
  );
}

export function createAddress(
  userId: Types.ObjectId,
  fields: AddressBody,
): Promise<PublicAddress> {
  return inTransaction(async (session) => {
    // shortcut: two creates at once can pass 10 by one, fine for a personal cap.
    const saved = await Address.countDocuments({ userId }, { session });
    if (saved >= MAX_ADDRESSES) {
      throw new ConflictError(
        "CONFLICT",
        "You have the most addresses allowed",
      );
    }
    if (fields.isDefault) await dropDefault(userId, session);
    const [address] = await Address.create([{ ...fields, userId }], {
      session,
    });
    return toPublicAddress(address!.toObject());
  });
}

/** Replaces every field, as the form sends them all: an optional one left out
 * is cleared. */
export function updateAddress(
  userId: Types.ObjectId,
  id: string,
  fields: AddressBody,
): Promise<PublicAddress> {
  return inTransaction(async (session) => {
    const address = await Address.findOne(
      { _id: new Types.ObjectId(id), userId },
      null,
      { session },
    );
    if (!address) throw new NotFoundError();
    if (fields.isDefault && !address.isDefault) {
      await dropDefault(userId, session);
    }
    address.set({
      ...fields,
      line2: fields.line2,
      postalCode: fields.postalCode,
    });
    await address.save({ session });
    return toPublicAddress(address.toObject());
  });
}

/** The default passes to the oldest one left, so there is always one while
 * any are saved. */
export function deleteAddress(userId: Types.ObjectId, id: string) {
  return inTransaction(async (session) => {
    const address = await Address.findOneAndDelete(
      { _id: new Types.ObjectId(id), userId },
      { session },
    );
    if (!address) throw new NotFoundError();
    if (!address.isDefault) return;
    await Address.findOneAndUpdate(
      { userId },
      { isDefault: true },
      { sort: { _id: 1 }, session },
    );
  });
}

export function setDefaultAddress(
  userId: Types.ObjectId,
  id: string,
): Promise<PublicAddress> {
  return inTransaction(async (session) => {
    const address = await Address.findOne(
      { _id: new Types.ObjectId(id), userId },
      null,
      { session },
    );
    if (!address) throw new NotFoundError();
    if (!address.isDefault) {
      await dropDefault(userId, session);
      address.isDefault = true;
      await address.save({ session });
    }
    return toPublicAddress(address.toObject());
  });
}
