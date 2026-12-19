import { model, Schema } from "mongoose";

import type { VisitFields } from "./visit.types.js";

const KEPT_SECONDS = 7 * 24 * 60 * 60;

// PRD §3.18.
const visitSchema = new Schema<VisitFields>({
  userId: { type: Schema.Types.ObjectId, required: true },
  productId: { type: Schema.Types.ObjectId, required: true },
  visitedAt: { type: Date, required: true },
});

visitSchema.index({ userId: 1, productId: 1 }, { unique: true });
// One person's, the newest first.
visitSchema.index({ userId: 1, visitedAt: -1 });
visitSchema.index({ visitedAt: 1 }, { expireAfterSeconds: KEPT_SECONDS });

export const Visit = model<VisitFields>("Visit", visitSchema);
