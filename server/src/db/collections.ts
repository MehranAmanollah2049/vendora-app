/** Collections that only hold runtime state; the demo seed never fills them. */
export const RUNTIME_COLLECTIONS = {
  rateLimits: "ratelimits",
  sessions: "sessions",
  codeChallenges: "codechallenges",
  oneTimeTokens: "onetimetokens",
  carts: "carts",
  webhookEvents: "webhookevents",
  geoCache: "geocache",
  // The story generator's claimed 36-hour slots.
  storyBatches: "storybatches",
  // Made by people in Profile, never by the seed (a seed reset ends them).
  passkeys: "passkeys",
  webauthnChallenges: "webauthnchallenges",
} as const;
