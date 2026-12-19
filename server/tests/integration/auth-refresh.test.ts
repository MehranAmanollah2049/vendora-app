import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import { Session } from "../../src/modules/auth/session.model.js";
import { User } from "../../src/modules/users/user.model.js";
import {
  cookieHeader,
  createUser,
  sessionIdOf,
  setCookies,
  signIn,
  type Jar,
} from "../helpers/auth.js";
import { useTestDb } from "../helpers/db.js";
import { APP_ORIGIN } from "../setup.js";

useTestDb();
const app = createApp();

function refresh(refreshToken?: string) {
  const req = request(app)
    .post("/api/v1/auth/refresh")
    .set("Origin", APP_ORIGIN);
  return refreshToken
    ? req.set("Cookie", cookieHeader({ refresh_token: refreshToken }))
    : req;
}

function me(accessToken: string) {
  return request(app)
    .get("/api/v1/me")
    .set("Cookie", cookieHeader({ access_token: accessToken }));
}

function expectCookiesCleared(res: request.Response) {
  const cookies = setCookies(res);
  for (const name of ["access_token", "refresh_token", "csrf_token"]) {
    expect(cookies[name]?.value).toBe("");
  }
}

const DAY = 24 * 60 * 60 * 1000;

let jar: Jar;
beforeEach(async () => {
  await createUser();
  jar = await signIn(app);
});

describe("POST /api/v1/auth/refresh: rotation", () => {
  it("rotates the refresh token and issues a working access token", async () => {
    const res = await refresh(jar.refresh_token);
    expect(res.status).toBe(204);
    expect(res.headers["cache-control"]).toBe("no-store");

    const c = setCookies(res);
    expect(c.refresh_token?.value).toMatch(/^[0-9a-f]{24}\./);
    expect(c.refresh_token?.value).not.toBe(jar.refresh_token);
    expect(sessionIdOf({ ...jar, refresh_token: c.refresh_token!.value })).toBe(
      sessionIdOf(jar),
    );
    expect(c.refresh_token?.attributes.path).toBe("/api/v1/auth");
    expect(c.refresh_token?.attributes.samesite).toBe("Strict");
    expect(c.csrf_token?.value).toBeTruthy();

    await me(c.access_token!.value).expect(200);
  });

  it("slides the expiry but never past the absolute expiry", async () => {
    const before = await Session.findById(sessionIdOf(jar)).lean();
    const nearEnd = new Date(Date.now() + DAY);
    await Session.updateOne(
      { _id: sessionIdOf(jar) },
      { absoluteExpiresAt: nearEnd, expiresAt: new Date(Date.now() + 60_000) },
    );

    const res = await refresh(jar.refresh_token).expect(204);
    const after = await Session.findById(sessionIdOf(jar)).lean();
    expect(after!.expiresAt.getTime()).toBe(nearEnd.getTime());
    expect(after!.previousTokenHash).toBe(before!.refreshTokenHash);
    expect(after!.rotatedAt).toBeInstanceOf(Date);
    expect(
      new Date(
        setCookies(res).refresh_token!.attributes.expires as string,
      ).getTime(),
    ).toBe(Math.floor(nearEnd.getTime() / 1000) * 1000);
  });

  it("needs no CSRF token, but still checks the Origin", async () => {
    await refresh(jar.refresh_token).expect(204);
    const res = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Origin", "https://evil.example")
      .set("Cookie", cookieHeader({ refresh_token: jar.refresh_token }));
    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ error: { code: "CSRF_FAILED" } });
  });
});

describe("POST /api/v1/auth/refresh: parallel tabs", () => {
  it("accepts the old token within 20 s without rotating again", async () => {
    const first = await refresh(jar.refresh_token).expect(204);
    const rotated = await Session.findById(sessionIdOf(jar)).lean();

    const late = await refresh(jar.refresh_token).expect(204);
    const c = setCookies(late);
    expect(c.refresh_token).toBeUndefined();
    expect(c.access_token?.value).toBeTruthy();
    expect(c.csrf_token?.value).toBeTruthy();
    await me(c.access_token!.value).expect(200);

    // Nothing changed, so the winner's new token still works.
    const after = await Session.findById(sessionIdOf(jar)).lean();
    expect(after!.refreshTokenHash).toBe(rotated!.refreshTokenHash);
    await refresh(setCookies(first).refresh_token!.value).expect(204);
  });

  it("lets simultaneous refreshes through with exactly one rotation", async () => {
    const results = await Promise.all(
      Array.from({ length: 4 }, () => refresh(jar.refresh_token)),
    );
    expect(results.map((r) => r.status)).toEqual([204, 204, 204, 204]);
    const rotations = results.filter((r) => setCookies(r).refresh_token);
    expect(rotations).toHaveLength(1);

    const session = await Session.findById(sessionIdOf(jar)).lean();
    expect(session!.revokedAt).toBeNull();
  });
});

describe("POST /api/v1/auth/refresh: reuse detection", () => {
  it("revokes the session when an old token comes back after 20 s", async () => {
    const first = await refresh(jar.refresh_token).expect(204);
    await Session.updateOne(
      { _id: sessionIdOf(jar) },
      { rotatedAt: new Date(Date.now() - 21_000) },
    );

    const res = await refresh(jar.refresh_token);
    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ error: { code: "SESSION_REVOKED" } });
    expectCookiesCleared(res);

    const session = await Session.findById(sessionIdOf(jar)).lean();
    expect(session).toMatchObject({ revokedReason: "reuse_detected" });

    // The thief's (or the victim's) newer token is dead too.
    const newer = await refresh(setCookies(first).refresh_token!.value);
    expect(newer.body).toMatchObject({ error: { code: "SESSION_REVOKED" } });
    await me(setCookies(first).access_token!.value).expect(401);
  });

  it("treats a wrong secret for a real session as reuse", async () => {
    const forged = `${sessionIdOf(jar)}.${"A".repeat(43)}`;
    const res = await refresh(forged);
    expect(res.body).toMatchObject({ error: { code: "SESSION_REVOKED" } });
  });
});

describe("POST /api/v1/auth/refresh: failures", () => {
  it.each([
    ["no cookie", undefined],
    ["a malformed token", "garbage"],
    ["an unknown session", `${"0".repeat(24)}.${"A".repeat(43)}`],
  ])("answers UNAUTHENTICATED for %s", async (_label, token) => {
    const res = await refresh(token);
    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ error: { code: "UNAUTHENTICATED" } });
    expectCookiesCleared(res);
  });

  it("answers UNAUTHENTICATED past the sliding expiry", async () => {
    await Session.updateOne(
      { _id: sessionIdOf(jar) },
      { expiresAt: new Date(Date.now() - 1000) },
    );
    const res = await refresh(jar.refresh_token);
    expect(res.body).toMatchObject({ error: { code: "UNAUTHENTICATED" } });
  });

  it("answers UNAUTHENTICATED past the absolute expiry", async () => {
    await Session.updateOne(
      { _id: sessionIdOf(jar) },
      { absoluteExpiresAt: new Date(Date.now() - 1000) },
    );
    const res = await refresh(jar.refresh_token);
    expect(res.body).toMatchObject({ error: { code: "UNAUTHENTICATED" } });
  });

  it("answers UNAUTHENTICATED for a deactivated user", async () => {
    await User.updateOne({}, { status: "deactivated" });
    const res = await refresh(jar.refresh_token);
    expect(res.body).toMatchObject({ error: { code: "UNAUTHENTICATED" } });
    expectCookiesCleared(res);
  });

  it("answers SESSION_REVOKED for a signed-out session", async () => {
    await Session.updateOne(
      { _id: sessionIdOf(jar) },
      { revokedAt: new Date(), revokedReason: "logout" },
    );
    const res = await refresh(jar.refresh_token);
    expect(res.body).toMatchObject({ error: { code: "SESSION_REVOKED" } });
    expectCookiesCleared(res);
  });
});
