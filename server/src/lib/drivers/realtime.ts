// Realtime events (PRD §8.1): `REALTIME_DRIVER=pusher` sends them through
// Pusher Channels; `noop` drops them. Publish only after the commit.
import Pusher from "pusher";

import { getEnv, type Env } from "../../config/env.js";

export type RealtimeDriver = {
  publish(
    channel: string,
    event: string,
    payload: Record<string, unknown>,
  ): Promise<void>;
  /** Signs a browser's subscription to a private channel. Check first that
   * this person may listen to it. */
  authorize(socketId: string, channel: string): { auth: string };
};

const noopDriver: RealtimeDriver = {
  publish: () => Promise.resolve(),
  authorize: () => ({ auth: "noop" }),
};

export function createPusherDriver(
  env: Pick<
    Env,
    "PUSHER_APP_ID" | "PUSHER_KEY" | "PUSHER_SECRET" | "PUSHER_CLUSTER"
  >,
): RealtimeDriver {
  const pusher = new Pusher({
    // The env schema requires all four with this driver.
    appId: env.PUSHER_APP_ID!,
    key: env.PUSHER_KEY!,
    secret: env.PUSHER_SECRET!,
    cluster: env.PUSHER_CLUSTER!,
    useTLS: true,
    timeout: 5_000,
  });
  return {
    async publish(channel, event, payload) {
      await pusher.trigger(channel, event, payload);
    },
    authorize: (socketId, channel) => ({
      auth: pusher.authorizeChannel(socketId, channel).auth,
    }),
  };
}

let driver: RealtimeDriver | undefined;

export function realtime(): RealtimeDriver {
  if (!driver) {
    const env = getEnv();
    driver =
      env.REALTIME_DRIVER === "pusher" ? createPusherDriver(env) : noopDriver;
  }
  return driver;
}
