import express, { Router } from "express";

import { rateLimit } from "../../middleware/rate-limit.js";
import { validate } from "../../middleware/validate.js";
import {
  heardController,
  suggestController,
  trendingController,
  voiceController,
} from "./search.controller.js";
import { heardQuery, suggestQuery } from "./search.schemas.js";

export const searchRoutes = Router();

/** Keeps one visitor from using up Gemini's free quota. */
const voicePerIp = rateLimit({
  name: "voice:ip",
  limit: 20,
  windowSeconds: 60 * 60,
});
/** Typing asks once per pause; generous, so offices behind one IP never hit it. */
const suggestPerIp = rateLimit({
  name: "suggest:ip",
  limit: 120,
  windowSeconds: 60,
});
/** What browsers record: at most 10 seconds, far below the limit. */
const recording = express.raw({
  type: ["audio/webm", "audio/mp4", "audio/ogg"],
  limit: "1mb",
});

searchRoutes.get(
  "/search/suggest",
  suggestPerIp,
  validate({ query: suggestQuery }),
  suggestController,
);
searchRoutes.get("/search/trending", trendingController);
searchRoutes.get(
  "/search/heard",
  validate({ query: heardQuery }),
  heardController,
);
searchRoutes.post("/search/voice", voicePerIp, recording, voiceController);
