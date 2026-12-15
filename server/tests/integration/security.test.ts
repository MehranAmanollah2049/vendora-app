// The security baseline of PRD §6 that exists before any feature.
import express from "express";
import { pinoHttp } from "pino-http";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { createApp } from "../../src/app.js";
import { logger, logSafeRequest } from "../../src/lib/logger.js";
import { checkOrigin } from "../../src/middleware/check-origin.js";
import { errorHandler } from "../../src/middleware/error-handler.js";
import { rateLimit } from "../../src/middleware/rate-limit.js";
import { requestId } from "../../src/middleware/request-id.js";
import { validate } from "../../src/middleware/validate.js";
import { useTestDb } from "../helpers/db.js";
import { APP_ORIGIN } from "../setup.js";

useTestDb();

/** A bare app around one route, with the real request id and error handler. */
function appWith(...handlers: express.RequestHandler[]) {
  const app = express();
  app.set("trust proxy", 1);
  app.use(requestId);
  app.use(pinoHttp({ logger }));
  app.use(express.json());
  app.post("/t", ...handlers, (_req, res) => {
    res.json({ data: { ok: true } });
  });
  app.get("/boom", () => {
    throw new Error("E11000 duplicate key: { email: 'a@b.c' }");
  });
  app.use(errorHandler);
  return app;
}

describe("unexpected errors", () => {
  it("answer a generic 500 with a requestId, never the message or stack", async () => {
    const res = await request(appWith()).get("/boom");
    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      error: {
        code: "INTERNAL_ERROR",
        message: "Something went wrong",
        requestId: res.headers["x-request-id"],
      },
    });
    expect(res.text).not.toMatch(/E11000|at .*\.ts/);
  });
});

describe("logSafeRequest", () => {
  it("drops the query string and query object", () => {
    const logged = logSafeRequest({
      id: "r1",
      url: "/api/v1/auth/google/callback?code=secret-code",
      query: { code: "secret-code" },
      params: {},
    });
    expect(logged).toEqual({ id: "r1", url: "/api/v1/auth/google/callback" });
  });
});

describe("checkOrigin", () => {
  const app = appWith(checkOrigin);

  it("blocks writes without the client's Origin", async () => {
    const res = await request(app).post("/t").send({});
    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ error: { code: "CSRF_FAILED" } });
    await request(app)
      .post("/t")
      .set("Origin", "https://evil.example")
      .expect(403);
  });

  it("allows writes from the client, by Origin or Referer", async () => {
    await request(app).post("/t").set("Origin", APP_ORIGIN).expect(200);
    await request(app)
      .post("/t")
      .set("Referer", `${APP_ORIGIN}/cart`)
      .expect(200);
  });

  it("applies to the real API router", async () => {
    const res = await request(createApp()).post("/api/v1/health").send({});
    expect(res.status).toBe(403);
  });
});

describe("validate", () => {
  const app = appWith(
    validate({ body: z.strictObject({ name: z.string().min(1) }) }),
  );

  it("rejects bad and unknown fields with 422 and every field listed", async () => {
    const res = await request(app).post("/t").send({ name: "", role: "admin" });
    expect(res.status).toBe(422);
    const { error } = res.body as {
      error: { code: string; details: { fields: Record<string, string> } };
    };
    expect(error.code).toBe("VALIDATION_ERROR");
    expect(Object.keys(error.details.fields).sort()).toEqual(["name", "role"]);
    expect(error.details.fields.role).toBe("Unknown field");
  });

  it("passes clean input", async () => {
    await request(app).post("/t").send({ name: "Mug" }).expect(200);
  });
});

describe("rateLimit", () => {
  const app = appWith(rateLimit({ name: "t:ip", limit: 2, windowSeconds: 60 }));
  const hit = (ip: string) =>
    request(app).post("/t").set("X-Forwarded-For", ip).send({});

  it("answers 429 with Retry-After past the limit, per IP", async () => {
    await hit("203.0.113.1").expect(200);
    await hit("203.0.113.1").expect(200);
    const res = await hit("203.0.113.1");
    expect(res.status).toBe(429);
    expect(res.body).toMatchObject({ error: { code: "RATE_LIMITED" } });
    expect(Number(res.headers["retry-after"])).toBeGreaterThanOrEqual(1);
    await hit("203.0.113.2").expect(200);
  });
});
