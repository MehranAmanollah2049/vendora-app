// Kurdish voice search (PRD §4.18): no browser recognizes Sorani, so Gemini
// writes down what was said. Nothing is stored.
import { getEnv } from "../../config/env.js";
import { AppError } from "../errors.js";
import { logger } from "../logger.js";

const PROMPT =
  "Someone says what they want to find in an online shop, in Central Kurdish (Sorani). Write down exactly what they say, in Sorani Arabic script, but brand and model names in Latin letters as their maker writes them (iPhone, Samsung). Answer with the words only, or with nothing if there is no speech.";

type Answer = {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
};

/** The words in a recording; "" when nothing was said. */
export async function transcribeKurdish(
  audio: Buffer,
  mimeType: string,
): Promise<string> {
  const { GEMINI_API_KEY: key, GEMINI_MODEL: model } = getEnv();
  const unavailable = (reason: unknown) => {
    logger.warn({ reason }, "voice search unavailable");
    return new AppError(503, "VOICE_UNAVAILABLE", "Voice search is busy");
  };
  if (!key) throw unavailable("GEMINI_API_KEY is not set");
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: PROMPT },
                { inlineData: { mimeType, data: audio.toString("base64") } },
              ],
            },
          ],
        }),
        signal: AbortSignal.timeout(20_000),
      },
    );
    // 429 once the free tier's quota is used up.
    if (!res.ok) throw new Error(`Gemini answered ${res.status}`);
    const { candidates } = (await res.json()) as Answer;
    const parts = candidates?.[0]?.content?.parts ?? [];
    return parts.map(({ text }) => text ?? "").join("");
  } catch (error) {
    throw unavailable(error instanceof Error ? error.message : error);
  }
}
