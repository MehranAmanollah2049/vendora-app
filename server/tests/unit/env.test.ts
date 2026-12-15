import { describe, expect, it } from "vitest";

import { EnvError, parseEnv } from "../../src/config/env.js";
import { TEST_ENV } from "../setup.js";

function problemsFor(raw: Record<string, string | undefined>): string[] {
  try {
    parseEnv(raw);
    return [];
  } catch (error) {
    if (error instanceof EnvError) return error.problems;
    throw error;
  }
}

describe("parseEnv", () => {
  it("accepts a complete environment and applies defaults", () => {
    const { TRUST_PROXY: _unset, ...rest } = TEST_ENV;
    const env = parseEnv(rest);
    expect(env.PORT).toBe(4000);
    expect(env.TRUST_PROXY).toBe(1);
  });

  it("lists every missing variable at once, empty counting as missing", () => {
    const problems = problemsFor({
      ...TEST_ENV,
      MONGODB_URI: undefined,
      APP_URL: "",
    });
    expect(problems).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^MONGODB_URI:/),
        expect.stringMatching(/^APP_URL:/),
      ]),
    );
  });

  it("refuses a driver that isn't built yet", () => {
    expect(problemsFor({ ...TEST_ENV, PAYMENT_DRIVER: "mockgateway" })).toEqual(
      [expect.stringMatching(/^PAYMENT_DRIVER:/)],
    );
  });
});
