import { model, Schema } from "mongoose";

import { RUNTIME_COLLECTIONS } from "../../db/collections.js";

type GeoCacheFields = {
  /** What was asked, or `queue`: whose turn it is to ask Nominatim. */
  _id: string;
  /** The answer, as JSON. */
  answer?: string;
  /** Only on `queue`: when the next request may go. */
  nextAt?: Date;
  /** Not on `queue`, which stays. */
  expiresAt?: Date;
};

const geoCacheSchema = new Schema<GeoCacheFields>(
  {
    _id: { type: String, required: true },
    answer: String,
    nextAt: Date,
    expiresAt: Date,
  },
  { collection: RUNTIME_COLLECTIONS.geoCache, versionKey: false },
);
geoCacheSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const GeoCache = model<GeoCacheFields>("GeoCache", geoCacheSchema);
