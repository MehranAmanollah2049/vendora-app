// Single-use links sent by email (PRD §5). Nothing here sends mail or touches
// HTTP.
import { trusted, type ClientSession, type Types } from "mongoose";

import { randomToken, sha256 } from "../../lib/tokens.js";
import {
  ONE_TIME_TOKEN_TTL_SECONDS,
  OneTimeToken,
  type OneTimeTokenDocument,
  type OneTimeTokenType,
} from "./one-time-token.model.js";

/**
 * Issues a new token of `type` for the user and returns the raw value, for
 * the email only. Any earlier unused token of the same type for that user
 * stops working, so only the newest link is ever valid.
 */
export async function issueOneTimeToken(
  type: OneTimeTokenType,
  userId: Types.ObjectId,
  now = new Date(),
): Promise<string> {
  const token = randomToken();
  await OneTimeToken.deleteMany({ userId, type, usedAt: null });
  await OneTimeToken.create({
    type,
    userId,
    tokenHash: sha256(token),
    expiresAt: new Date(
      now.getTime() + ONE_TIME_TOKEN_TTL_SECONDS[type] * 1000,
    ),
  });
  return token;
}

function liveFilter(type: OneTimeTokenType, raw: string, now: Date) {
  return {
    type,
    tokenHash: sha256(raw),
    usedAt: null,
    // `sanitizeFilter` is on: operators the server writes itself are trusted.
    expiresAt: trusted({ $gt: now }),
  };
}

/** The token, if it is of `type`, unused and not expired. */
export async function findLiveToken(
  type: OneTimeTokenType,
  raw: string,
  now = new Date(),
): Promise<OneTimeTokenDocument | null> {
  return OneTimeToken.findOne(liveFilter(type, raw, now));
}

/**
 * Marks the token used, in one atomic step: of two concurrent requests with
 * the same link, only one gets the token back. Null if it isn't live.
 */
export async function consumeToken(
  type: OneTimeTokenType,
  raw: string,
  session: ClientSession,
  now = new Date(),
): Promise<OneTimeTokenDocument | null> {
  return OneTimeToken.findOneAndUpdate(
    liveFilter(type, raw, now),
    { $set: { usedAt: now } },
    { returnDocument: "after", session },
  );
}
