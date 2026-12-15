// Realtime events (PRD §8.1): `REALTIME_DRIVER=noop` drops them. Pusher joins
// with the first page that listens. Publish only through `afterCommit()`.
export type RealtimeDriver = {
  publish(
    channel: string,
    event: string,
    payload: Record<string, unknown>,
  ): Promise<void>;
};

const noopDriver: RealtimeDriver = {
  publish: () => Promise.resolve(),
};

export function realtime(): RealtimeDriver {
  return noopDriver;
}
