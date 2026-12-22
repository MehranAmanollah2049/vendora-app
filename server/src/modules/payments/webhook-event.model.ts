import { model, Schema } from "mongoose";

import { RUNTIME_COLLECTIONS } from "../../db/collections.js";

const DAY_SECONDS = 24 * 60 * 60;

/** MockGateway events that were dealt with (PRD §3.23): they can come twice. */
type WebhookEventFields = { _id: string; createdAt: Date };

const webhookEventSchema = new Schema<WebhookEventFields>(
  { _id: { type: String, required: true } },
  {
    collection: RUNTIME_COLLECTIONS.webhookEvents,
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  },
);
webhookEventSchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: 30 * DAY_SECONDS },
);

export const WebhookEvent = model<WebhookEventFields>(
  "WebhookEvent",
  webhookEventSchema,
);
