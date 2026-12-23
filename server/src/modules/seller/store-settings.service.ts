import type { Types } from "mongoose";

import {
  ConflictError,
  isDuplicateKeyError,
  NotFoundError,
} from "../../lib/errors.js";
import { Store, type StoreFields } from "../stores/store.model.js";
import type { StorePatch } from "./seller.schemas.js";
import type { StoreSettings } from "./seller.types.js";

function toSettings(store: StoreFields): StoreSettings {
  return {
    id: store._id.toHexString(),
    name: store.name,
    slug: store.slug,
    logo: store.logo ?? null,
    description: store.description ?? null,
    businessType: store.businessType,
    returnDays: store.returnDays,
    contact: store.contact,
    address: store.address,
  };
}

/** Store settings (PRD §12.7). */
export async function getStoreSettings(
  storeId: Types.ObjectId,
): Promise<StoreSettings> {
  const store = await Store.findById(storeId).lean();
  if (!store) throw new NotFoundError("Store not found");
  return toSettings(store);
}

/** Saves the fields sent; the public store page shows them at once. */
export async function updateStoreSettings(
  storeId: Types.ObjectId,
  patch: StorePatch,
): Promise<StoreSettings> {
  const { logo, ...fields } = patch;
  const update = {
    $set: { ...fields, ...(logo && { logo }) },
    ...(logo === null && { $unset: { logo: 1 } }),
  };
  let store: StoreFields | null;
  try {
    store = await Store.findByIdAndUpdate(storeId, update, {
      returnDocument: "after",
      runValidators: true,
    }).lean();
  } catch (error) {
    // Store names are unique whatever the case.
    if (isDuplicateKeyError(error)) {
      throw new ConflictError("CONFLICT", "Another store has this name", {
        fields: { name: "Another store has this name" },
      });
    }
    throw error;
  }
  if (!store) throw new NotFoundError("Store not found");
  return toSettings(store);
}
