// Card payments (PRD §8.3): `PAYMENT_DRIVER=fake` succeeds at once (tests).
// The MockGateway driver and the exact intent shape come in the payments
// phase, once its docs are read (PRD §15.1).
import { randomUUID } from "node:crypto";

export type PaymentIntent = {
  id: string;
  amount: number; // integer cents
  status: "requires_payment" | "succeeded" | "failed";
};

export type PaymentDriver = {
  createIntent(amount: number): Promise<PaymentIntent>;
  /** Re-reads the intent from the provider: webhooks never trust the body. */
  retrieveIntent(id: string): Promise<PaymentIntent | undefined>;
};

export function createFakePaymentDriver(): PaymentDriver {
  const intents = new Map<string, PaymentIntent>();
  return {
    createIntent(amount) {
      const intent: PaymentIntent = {
        id: `pi_fake_${randomUUID()}`,
        amount,
        status: "succeeded",
      };
      intents.set(intent.id, intent);
      return Promise.resolve(intent);
    },
    retrieveIntent: (id) => Promise.resolve(intents.get(id)),
  };
}

let cached: PaymentDriver | undefined;

export function payments(): PaymentDriver {
  return (cached ??= createFakePaymentDriver());
}
