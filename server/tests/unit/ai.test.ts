import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getEnv } from "../../src/config/env.js";
import { aiEnabled, askAi } from "../../src/lib/drivers/ai.js";

const env = getEnv();
const keys = { gemini: env.GEMINI_API_KEY, groq: env.GROQ_API_KEY };
const fetchMock = vi.fn<typeof fetch>();
const groq = (text: string) =>
  Response.json({ choices: [{ message: { content: text } }] });
const urls = () => fetchMock.mock.calls.map(([url]) => url as string);

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock.mockReset());
  env.GEMINI_API_KEY = "gemini-key";
  env.GROQ_API_KEY = "groq-key";
});
afterEach(() => {
  vi.unstubAllGlobals();
  env.GEMINI_API_KEY = keys.gemini;
  env.GROQ_API_KEY = keys.groq;
});

describe("askAi", () => {
  it("asks Gemini first and nobody else when it answers", async () => {
    fetchMock.mockResolvedValue(
      Response.json({ candidates: [{ content: { parts: [{ text: "hi" }] } }] }),
    );
    expect(await askAi(["prompt", "data"], 1000)).toBe("hi");
    expect(urls()).toEqual([expect.stringContaining("generativelanguage")]);
  });

  it("asks Groq, with the same prompt and JSON mode, when Gemini answers 429", async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 429 }))
      .mockResolvedValueOnce(groq('{"ok":true}'));
    expect(await askAi(["prompt", "data"], 1000, { json: true })).toBe(
      '{"ok":true}',
    );
    expect(urls()[1]).toContain("api.groq.com");
    const body = JSON.parse(fetchMock.mock.calls[1]![1]!.body as string) as {
      messages: { content: string }[];
      response_format: unknown;
    };
    expect(body.messages[0]!.content).toBe("prompt\n\ndata");
    expect(body.response_format).toEqual({ type: "json_object" });
  });

  it("goes straight to Groq without a Gemini key", async () => {
    env.GEMINI_API_KEY = undefined;
    fetchMock.mockResolvedValue(groq("hi"));
    expect(await askAi(["prompt"], 1000)).toBe("hi");
    expect(urls()).toEqual(["https://api.groq.com/openai/v1/chat/completions"]);
    expect(aiEnabled()).toBe(true);
  });

  it("throws when Gemini fails and there is no Groq key, or both fail", async () => {
    env.GROQ_API_KEY = undefined;
    fetchMock.mockResolvedValue(new Response(null, { status: 429 }));
    await expect(askAi(["prompt"], 1000)).rejects.toThrow(
      "Gemini answered 429",
    );
    env.GROQ_API_KEY = "groq-key";
    await expect(askAi(["prompt"], 1000)).rejects.toThrow("Groq answered 429");
  });

  it("is off without any key", () => {
    env.GEMINI_API_KEY = undefined;
    env.GROQ_API_KEY = undefined;
    expect(aiEnabled()).toBe(false);
  });
});
