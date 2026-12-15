import request, { type Response } from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ up: true }));

vi.mock("../../src/db/connect.js", () => ({
  connectDb: () =>
    db.up ? Promise.resolve() : Promise.reject(new Error("unreachable")),
  pingDb: () => Promise.resolve(db.up),
}));

const { createApp } = await import("../../src/app.js");
const app = createApp();

type Body = {
  data?: Record<string, unknown>;
  error?: { code: string; message: string; requestId: string };
};
const body = (res: Response) => res.body as Body;

describe("GET /api/v1/health", () => {
  beforeEach(() => {
    db.up = true;
  });

  it("reports api and db up, the API version and commit", async () => {
    const res = await request(app).get("/api/v1/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      data: { api: "up", db: "up", apiVersion: 1, commit: "local" },
    });
    expect(res.headers["cache-control"]).toBe("no-store");
  });

  it("returns 503 with db down when MongoDB is unreachable", async () => {
    db.up = false;
    const res = await request(app).get("/api/v1/health");
    expect(res.status).toBe(503);
    expect(body(res).data).toMatchObject({ api: "up", db: "down" });
  });

  it("sends X-API-Version, a request id and API security headers", async () => {
    const res = await request(app).get("/api/v1/health");
    expect(res.headers["x-api-version"]).toBe("1");
    expect(res.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.headers["content-security-policy"]).toContain(
      "default-src 'none'",
    );
    expect(res.headers["referrer-policy"]).toBe("no-referrer");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-powered-by"]).toBeUndefined();
    // Same-origin through the client rewrite: no CORS (PRD §1.2).
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });
});

describe("errors", () => {
  it("renders unknown routes as the 404 envelope with X-API-Version", async () => {
    const res = await request(app).get("/api/v1/nope");
    expect(res.status).toBe(404);
    expect(res.headers["x-api-version"]).toBe("1");
    expect(res.body).toEqual({
      error: {
        code: "NOT_FOUND",
        message: "Route not found",
        requestId: res.headers["x-request-id"],
      },
    });
  });

  it("rejects malformed JSON with 400 BAD_REQUEST", async () => {
    const res = await request(app)
      .post("/api/v1/health")
      .set("Content-Type", "application/json")
      .send("{not json");
    expect(res.status).toBe(400);
    expect(body(res).error?.code).toBe("BAD_REQUEST");
  });

  it("rejects bodies over 100 kB with 413 PAYLOAD_TOO_LARGE", async () => {
    const res = await request(app)
      .post("/api/v1/health")
      .set("Content-Type", "application/json")
      .send(JSON.stringify({ big: "x".repeat(110 * 1024) }));
    expect(res.status).toBe(413);
    expect(body(res).error?.code).toBe("PAYLOAD_TOO_LARGE");
  });
});
