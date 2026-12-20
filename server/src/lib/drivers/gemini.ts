// One call to Gemini (PRD §8.3), shared by voice search and the review
// summary. Throws without a key, on a timeout or on any error answer.
import { getEnv } from "../../config/env.js";

type Answer = {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
};

export type Part =
  { text: string } | { inlineData: { mimeType: string; data: string } };

/** Gemini's text answer; with `json`, a JSON text. */
export async function askGemini(
  parts: Part[],
  timeoutMs: number,
  { json = false, temperature = 0 } = {},
): Promise<string> {
  const { GEMINI_API_KEY: key, GEMINI_MODEL: model } = getEnv();
  if (!key) throw new Error("GEMINI_API_KEY is not set");
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: {
          temperature,
          ...(json && { responseMimeType: "application/json" }),
        },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    },
  );
  // 429 once the free tier's quota is used up.
  if (!res.ok) throw new Error(`Gemini answered ${res.status}`);
  const { candidates } = (await res.json()) as Answer;
  const answer = candidates?.[0]?.content?.parts ?? [];
  return answer.map(({ text }) => text ?? "").join("");
}

export const reasonOf = (error: unknown) =>
  error instanceof Error ? error.message : error;
