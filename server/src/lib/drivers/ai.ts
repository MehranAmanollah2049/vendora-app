// Text questions to the AI (PRD §8.3): Gemini first, Groq when Gemini fails
// (429 once its free quota is used up, a timeout) or has no key. Translations
// and review summaries ask here; voice search sends audio, so Gemini only.
import { getEnv } from "../../config/env.js";
import { logger } from "../logger.js";
import { askGemini, reasonOf } from "./gemini.js";

type Options = { json?: boolean; temperature?: number };

/** Whether any AI can answer: without a key there are no translations or
 * summaries. */
export function aiEnabled(): boolean {
  const { GEMINI_API_KEY, GROQ_API_KEY } = getEnv();
  return Boolean(GEMINI_API_KEY || GROQ_API_KEY);
}

/** The answer to `texts` (the prompt, then its data); with `json`, a JSON text.
 * Throws when every AI with a key failed. */
export async function askAi(
  texts: string[],
  timeoutMs: number,
  options: Options = {},
): Promise<string> {
  const { GEMINI_API_KEY, GROQ_API_KEY } = getEnv();
  if (GEMINI_API_KEY) {
    try {
      return await askGemini(
        texts.map((text) => ({ text })),
        timeoutMs,
        options,
      );
    } catch (error) {
      if (!GROQ_API_KEY) throw error;
      logger.warn({ reason: reasonOf(error) }, "Gemini failed, asking Groq");
    }
  }
  return askGroq(texts, timeoutMs, options);
}

type GroqAnswer = { choices?: { message?: { content?: string } }[] };

async function askGroq(
  texts: string[],
  timeoutMs: number,
  { json = false, temperature = 0 }: Options,
): Promise<string> {
  const { GROQ_API_KEY: key, GROQ_MODEL: model } = getEnv();
  if (!key) throw new Error("GROQ_API_KEY is not set");
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model,
      messages: [{ role: "user", content: texts.join("\n\n") }],
      temperature,
      ...(json && { response_format: { type: "json_object" } }),
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  // 429 once its free quota is used up too.
  if (!res.ok) throw new Error(`Groq answered ${res.status}`);
  const { choices } = (await res.json()) as GroqAnswer;
  return choices?.[0]?.message?.content ?? "";
}
