import { Router } from "express";
import { z } from "zod";

import { getEnv } from "../../config/env.js";
import { UnauthorizedError } from "../../lib/errors.js";
import { safeEqual } from "../../lib/tokens.js";
import { ensureDb } from "../../middleware/ensure-db.js";
import { confirmPayment } from "../orders/payment.service.js";
import { confirmDeposit } from "../wallet/deposit.service.js";
import { WebhookEvent } from "./webhook-event.model.js";

/** What we read of an event; MockGateway sends much more. */
const eventBody = z.object({
  id: z.string().min(1).max(200),
  type: z.string(),
  data: z.object({ object: z.object({ id: z.string().min(1).max(200) }) }),
});

/** The Stripe template's events (PRD §8.3). */
const HEARD = [
  "payment_intent.succeeded",
  "payment_intent.payment_failed",
  "payment_intent.requires_action",
  "payment_intent.processing",
  "payment_intent.canceled",
];

/** Machine endpoints: no cookies, so mounted before the origin check. */
export const webhookRoutes = Router();

webhookRoutes.post(
  "/webhooks/mockgateway",
  async (req, res, next) => {
    const secret = getEnv().MOCKGATEWAY_WEBHOOK_SECRET;
    if (!secret || !safeEqual(req.get("X-API-Key") ?? "", secret)) {
      throw new UnauthorizedError("WEBHOOK_INVALID", "Wrong webhook password");
    }
    await ensureDb(req, res, next);
  },
  async (req, res) => {
    const event = eventBody.safeParse(req.body);
    // Each re-reads the payment from the gateway; the type only tells a
    // declined card from a page nobody used yet.
    if (event.data && HEARD.includes(event.data.type)) {
      const { id, type, data } = event.data;
      const declined = type === "payment_intent.payment_failed";
      if (!(await WebhookEvent.exists({ _id: id }))) {
        // An order's or a top-up's: the other one finds nothing.
        await confirmPayment(data.object.id, declined);
        await confirmDeposit(data.object.id, declined);
        // Last: an event that failed must work when it comes again.
        await WebhookEvent.updateOne({ _id: id }, {}, { upsert: true });
      }
    }
    res.json({ data: { received: true } });
  },
);
