import type { RequestHandler } from "express";

import { transcribeKurdish } from "../../lib/drivers/speech.js";
import { AppError } from "../../lib/errors.js";
import { requestLocale } from "../../lib/locale.js";
import { consume } from "../../lib/rate-limit.js";
import { cachePublicly } from "../../lib/public-cache.js";
import type { HeardQuery, SuggestQuery } from "./search.schemas.js";
import { shopNames, suggest, trending, whatWasSaid } from "./search.service.js";

export const suggestController: RequestHandler = async (req, res) => {
  const { q } = req.query as unknown as SuggestQuery;
  const data = await suggest(q, requestLocale(req));
  cachePublicly(res).json({ data });
};

export const trendingController: RequestHandler = async (req, res) => {
  const data = await trending(requestLocale(req));
  cachePublicly(res).json({ data });
};

/** Keeps one visitor from using up Gemini's free quota. */
const MEANINGS = { name: "heard:ip", limit: 30, windowSeconds: 60 * 60 };

export const heardController: RequestHandler = async (req, res) => {
  const { q, in: only } = req.query as unknown as HeardQuery;
  // Over the limit it still matches by sound.
  const mayAsk = () =>
    consume(MEANINGS, req.ip ?? "").then(
      () => true,
      () => false,
    );
  const data = { text: await whatWasSaid(q, only, mayAsk) };
  cachePublicly(res).json({ data });
};

export const voiceController: RequestHandler = async (req, res) => {
  const audio: unknown = req.body;
  if (!Buffer.isBuffer(audio) || audio.length === 0) {
    throw new AppError(415, "UNSUPPORTED_MEDIA", "Send a short recording");
  }
  // Without the codec: "audio/webm;codecs=opus".
  const type = req.get("content-type")!.split(";")[0]!;
  const heard = await transcribeKurdish(audio, type, await shopNames());
  const text = heard.replace(/\s+/g, " ").trim().slice(0, 100).trim();
  res.json({ data: { text } });
};
