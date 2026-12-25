// Tests never read server/.env: they get a fixed, valid environment.
import { randomBytes, randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";

import { inject } from "vitest";

/** This test file's own database on the shared in-memory replica set. */
function testDbUri(): string {
  const url = new URL(inject("mongoUri"));
  url.pathname = `/test_${randomUUID().slice(0, 8)}`;
  return url.toString();
}

export const TEST_ENV: Record<string, string> = {
  NODE_ENV: "test",
  MONGODB_URI: testDbUri(),
  APP_URL: "http://localhost:3000",
  TRUST_PROXY: "1",
  JWT_SECRET: randomBytes(32).toString("base64"),
  CSRF_SECRET: randomBytes(32).toString("base64"),
  CODE_HMAC_SECRET: randomBytes(32).toString("base64"),
  OAUTH_COOKIE_SECRET: randomBytes(32).toString("base64"),
  TOTP_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
  GOOGLE_CLIENT_ID: "test-client-id",
  GOOGLE_CLIENT_SECRET: "test-client-secret",
  TELEGRAM_BOT_TOKEN: "123456:test-token",
  COOKIE_SECURE: "false",
  MAIL_DRIVER: "console",
  STORAGE_DRIVER: "local",
  // Each test file writes its uploads to its own temporary folder.
  UPLOAD_DIR: path.join(tmpdir(), `vendora-test-uploads-${randomUUID()}`),
  JOB_DRIVER: "local",
  REALTIME_DRIVER: "noop",
  PAYMENT_DRIVER: "fake",
  MOCKGATEWAY_WEBHOOK_SECRET: "test-webhook-password",
  LOG_LEVEL: "silent",
};

export const APP_ORIGIN = TEST_ENV.APP_URL!;

Object.assign(process.env, TEST_ENV);
