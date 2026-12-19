import type { Types } from "mongoose";

import { Address } from "./address.model.js";
import type { AddressFields, PublicAddress } from "./address.types.js";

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
