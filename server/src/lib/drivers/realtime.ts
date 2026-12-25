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
  /** Signs a browser's subscription to a private channel, or a presence
   * channel as `member` (who the others see in it). Check first that this
   * person may listen to it. */
  authorize(
    socketId: string,
    channel: string,
    member?: string,
  ): { auth: string; channel_data?: string };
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
    authorize: (socketId, channel, member) => {
      const signed = member
        ? pusher.authorizeChannel(socketId, channel, { user_id: member })
        : pusher.authorizeChannel(socketId, channel);
      return { auth: signed.auth, channel_data: signed.channel_data };
    },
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
