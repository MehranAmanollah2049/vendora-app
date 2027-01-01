// The one Pusher connection (PRD §8.1): opened by the first listener, closed
// with the last, so a page with nothing live never connects or downloads the
// library (guests connect only beside stories and on a product page).
import type Pusher from "pusher-js";

import { api } from "~/lib/api-client";

const KEY = process.env.NEXT_PUBLIC_PUSHER_KEY;
const CLUSTER = process.env.NEXT_PUBLIC_PUSHER_CLUSTER;

export type Handler = (event: string, data: unknown) => void;

let connection: Promise<Pusher> | undefined;
/** Listeners per channel. */
const listeners = new Map<string, number>();

async function connect(key: string, cluster: string): Promise<Pusher> {
  const { default: PusherClient } = await import("pusher-js");
  return new PusherClient(key, {
    cluster,
    channelAuthorization: {
      endpoint: "/api/v1/realtime/auth",
      transport: "ajax",
      // Through the API client: CSRF, and a refresh when the token expired.
      customHandler: ({ socketId, channelName }, callback) => {
        api
          .post<{ auth: string }>("/realtime/auth", {
            socketId,
            channel: channelName,
          })
          .then(
            (data) => callback(null, data),
            (error: Error) => callback(error, null),
          );
      },
    },
  });
}

/** Calls `handler` for every event on `channel` until the returned function
 * runs. Without Pusher keys nothing is live. */
export function listen(channel: string, handler: Handler): () => void {
  if (!KEY || !CLUSTER) return () => undefined;
  listeners.set(channel, (listeners.get(channel) ?? 0) + 1);
  const current = (connection ??= connect(KEY, CLUSTER));
  // The library didn't load (offline): the next listener tries again.
  const failed = () => {
    if (connection === current) connection = undefined;
  };
  current.then(
    (pusher) => pusher.subscribe(channel).bind_global(handler),
    failed,
  );

  return () => {
    const left = listeners.get(channel)! - 1;
    if (left > 0) listeners.set(channel, left);
    else listeners.delete(channel);
    current.then((pusher) => {
      pusher.channel(channel)?.unbind_global(handler);
      // Someone may have started listening again meanwhile.
      if (!listeners.has(channel)) pusher.unsubscribe(channel);
      if (listeners.size === 0 && connection === current) {
        pusher.disconnect();
        connection = undefined;
      }
    }, failed);
  };
}
