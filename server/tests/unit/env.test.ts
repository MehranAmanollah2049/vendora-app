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

  it("wants the Gmail keys for smtp, and real mail and cookies in production", () => {
    expect(problemsFor({ ...TEST_ENV, MAIL_DRIVER: "smtp" })).toEqual([
      expect.stringMatching(/^SMTP_USER:/),
      expect.stringMatching(/^SMTP_PASS:/),
      expect.stringMatching(/^MAIL_FROM:/),
    ]);
    expect(problemsFor({ ...TEST_ENV, NODE_ENV: "production" })).toEqual([
      expect.stringMatching(/^MAIL_DRIVER:/),
      expect.stringMatching(/^COOKIE_SECURE:/),
    ]);
  });

  it("wants the four Pusher keys for the pusher driver", () => {
    expect(problemsFor({ ...TEST_ENV, REALTIME_DRIVER: "pusher" })).toEqual([
      expect.stringMatching(/^PUSHER_APP_ID:/),
      expect.stringMatching(/^PUSHER_KEY:/),
      expect.stringMatching(/^PUSHER_SECRET:/),
      expect.stringMatching(/^PUSHER_CLUSTER:/),
    ]);
  });

  it("refuses a secret shorter than 32 bytes", () => {
    expect(problemsFor({ ...TEST_ENV, JWT_SECRET: "c2hvcnQ=" })).toEqual([
      expect.stringMatching(/^JWT_SECRET:/),
    ]);
  });

  it("wants the MockGateway keys for the mockgateway driver", () => {
    expect(
      problemsFor({
        ...TEST_ENV,
        PAYMENT_DRIVER: "mockgateway",
        MOCKGATEWAY_WEBHOOK_SECRET: "",
      }),
    ).toEqual([
      expect.stringMatching(/^MOCKGATEWAY_SLUG:/),
      expect.stringMatching(/^MOCKGATEWAY_API_KEY:/),
      expect.stringMatching(/^MOCKGATEWAY_WEBHOOK_SECRET:/),
    ]);
  });

  it("needs the QStash keys and the server's address for the qstash driver", () => {
    expect(problemsFor({ ...TEST_ENV, JOB_DRIVER: "qstash" })).toEqual([
      expect.stringMatching(/^SERVER_URL:/),
      expect.stringMatching(/^QSTASH_URL:/),
      expect.stringMatching(/^QSTASH_TOKEN:/),
      expect.stringMatching(/^QSTASH_CURRENT_SIGNING_KEY:/),
      expect.stringMatching(/^QSTASH_NEXT_SIGNING_KEY:/),
    ]);
  });

  it("wants the Blob token for the vercel-blob driver", () => {
    expect(problemsFor({ ...TEST_ENV, STORAGE_DRIVER: "vercel-blob" })).toEqual(
      [expect.stringMatching(/^BLOB_READ_WRITE_TOKEN:/)],
    );
  });

  it("refuses a driver that isn't built", () => {
    expect(problemsFor({ ...TEST_ENV, JOB_DRIVER: "cron" })).toEqual([
      expect.stringMatching(/^JOB_DRIVER:/),
    ]);
  });
});
