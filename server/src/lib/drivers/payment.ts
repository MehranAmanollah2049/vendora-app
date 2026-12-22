// Card payments (PRD §8.3): `PAYMENT_DRIVER=mockgateway` uses MockGateway's
// Stripe template, no real money; `fake` succeeds at once (tests).
import { randomUUID } from "node:crypto";

import { z } from "zod";

import { getEnv, type Env } from "../../config/env.js";
import { AppError } from "../errors.js";
import { logger } from "../logger.js";

export type PaymentIntent = {
  id: string;
  amount: number; // integer cents
  /** A declined card stays `requires_payment`: the buyer can try again.
   * `pending`: the gateway still decides (3D Secure, processing, authorised
   * but not captured); no money yet, and its page can't be used again. */
  status: "requires_payment" | "pending" | "succeeded" | "canceled";
};

export type PaymentDriver = {
  /** `url`: where the buyer pays. They come back to `returnUrl`, with
   * `redirect_status=succeeded|failed` added. */
  /** For an order or for a wallet top-up. */
  createIntent(input: {
    amount: number;
    orderId?: string;
    depositId?: string;
    returnUrl: string;
  }): Promise<{ id: string; url: string }>;
  /** Re-reads the intent from the provider: webhooks never trust the body. */
  retrieveIntent(id: string): Promise<PaymentIntent | undefined>;
};

export function createFakePaymentDriver(): PaymentDriver {
  const intents = new Map<string, PaymentIntent>();
  return {
    createIntent({ amount, returnUrl }) {
      const id = `pi_fake_${randomUUID()}`;
      intents.set(id, { id, amount, status: "succeeded" });
      return Promise.resolve({ id, url: returnUrl });
    },
    retrieveIntent: (id) => Promise.resolve(intents.get(id)),
  };
}

const intentShape = z.object({
  id: z.string(),
  // Not `amount_received`: MockGateway fills it before anyone has paid.
  amount: z.number().int(),
  status: z.string(),
});
const newIntentShape = intentShape.extend({
  next_action: z.object({ redirect_to_url: z.object({ url: z.url() }) }),
});

export function createMockGatewayDriver({
  MOCKGATEWAY_SLUG,
  MOCKGATEWAY_API_KEY,
}: Pick<Env, "MOCKGATEWAY_SLUG" | "MOCKGATEWAY_API_KEY">): PaymentDriver {
  /** `undefined` when there is no such payment. */
  async function call<T>(
    path: string,
    shape: z.ZodType<T>,
    body?: object,
  ): Promise<T | undefined> {
    try {
      const res = await fetch(
        `https://mockgateway.com/api/pg/${MOCKGATEWAY_SLUG}${path}`,
        {
          method: body ? "POST" : "GET",
          headers: {
            // The env schema requires both with this driver.
            Authorization: `Bearer ${MOCKGATEWAY_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: body && JSON.stringify(body),
          signal: AbortSignal.timeout(10_000),
        },
      );
      if (res.status === 404 && !body) return undefined;
      if (!res.ok) throw new Error(`MockGateway answered ${res.status}`);
      return shape.parse(await res.json());
    } catch (err) {
      logger.error({ err }, "payment provider failed");
      throw new AppError(
        502,
        "PAYMENT_PROVIDER_ERROR",
        "The payment page isn't available. Try again",
      );
    }
  }
  return {
    async createIntent({ amount, orderId, depositId, returnUrl }) {
      const intent = (await call("/init", newIntentShape, {
        amount,
        currency: "usd",
        metadata: orderId ? { order_id: orderId } : { deposit_id: depositId },
        return_url: returnUrl,
      }))!;
      return { id: intent.id, url: intent.next_action.redirect_to_url.url };
    },
    async retrieveIntent(id) {
      const intent = await call(
        `/verify/${encodeURIComponent(id)}`,
        intentShape,
      );
      return (
        intent && {
          id: intent.id,
          amount: intent.amount,
          status: statusOf(intent.status),
        }
      );
    },
  };
}

/** MockGateway's Stripe statuses (PRD §8.3) in our words. */
function statusOf(status: string): PaymentIntent["status"] {
  if (status === "succeeded" || status === "canceled") return status;
  if (["processing", "requires_action", "requires_capture"].includes(status)) {
    return "pending";
  }
  return "requires_payment";
}

let driver: PaymentDriver | undefined;

export function payments(): PaymentDriver {
  if (!driver) {
    const env = getEnv();
    driver =
      env.PAYMENT_DRIVER === "mockgateway"
        ? createMockGatewayDriver(env)
        : createFakePaymentDriver();
  }
  return driver;
}
