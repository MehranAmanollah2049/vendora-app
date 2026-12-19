import type { RequestHandler } from "express";

import { transcribeKurdish } from "../../lib/drivers/speech.js";
import { AppError } from "../../lib/errors.js";
import { requestLocale } from "../../lib/locale.js";
import { cachePublicly } from "../../lib/public-cache.js";
import type { SuggestQuery } from "./search.schemas.js";
import { suggest, trending } from "./search.service.js";

export const suggestController: RequestHandler = async (req, res) => {
  const { q } = req.query as unknown as SuggestQuery;
  const data = await suggest(q, requestLocale(req));
  cachePublicly(res).json({ data });
};

export const trendingController: RequestHandler = async (req, res) => {
  const data = await trending(requestLocale(req));
  cachePublicly(res).json({ data });
};

export const voiceController: RequestHandler = async (req, res) => {
  const audio: unknown = req.body;
  if (!Buffer.isBuffer(audio) || audio.length === 0) {
    throw new AppError(415, "UNSUPPORTED_MEDIA", "Send a short recording");
  }
  // Without the codec: "audio/webm;codecs=opus".
  const type = req.get("content-type")!.split(";")[0]!;
  const heard = await transcribeKurdish(audio, type);
  const text = heard.replace(/\s+/g, " ").trim().slice(0, 100).trim();
  res.json({ data: { text } });
};
