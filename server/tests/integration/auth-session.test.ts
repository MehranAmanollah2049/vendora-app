import express from "express";
import cookieParser from "cookie-parser";
import { SignJWT } from "jose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import {
  authSettings,
  JWT_AUDIENCE,
  JWT_ISSUER,
} from "../../src/config/auth.js";
import { isCsrfTokenValid } from "../../src/lib/tokens.js";
import { authenticate } from "../../src/middleware/authenticate.js";
import { checkOrigin } from "../../src/middleware/check-origin.js";
import { errorHandler } from "../../src/middleware/error-handler.js";
import { requestId } from "../../src/middleware/request-id.js";
import { Session } from "../../src/modules/auth/session.model.js";
import { User } from "../../src/modules/users/user.model.js";
import type { Role } from "../../src/modules/users/user.types.js";
import {
  cookieHeader,
  createUser,
  setCookies,
  signIn as signInWith,
} from "../helpers/auth.js";
import { useTestDb } from "../helpers/db.js";
import { APP_ORIGIN } from "../setup.js";

useTestDb();
const app = createApp();

type Jar = { access_token: string; refresh_token: string; csrf_token: string };

const signIn = (email = "person@example.com"): Promise<Jar> =>
  signInWith(app, email);

const sessionIdOf = (jar: Jar) => jar.refresh_token.split(".")[0]!;

function me(cookies: Record<string, string>) {
  return request(app).get("/api/v1/me").set("Cookie", cookieHeader(cookies));
}

function expectCookiesCleared(res: request.Response) {
  const cookies = setCookies(res);
  for (const name of ["access_token", "refresh_token", "csrf_token"]) {
    expect(cookies[name]?.value).toBe("");
    expect(cookies[name]?.attributes.expires).toBe(
      "Thu, 01 Jan 1970 00:00:00 GMT",
    );
  }
}

describe("GET /api/v1/me", () => {
  it.each<Role>(["admin", "user"])("returns the %s's user", async (role) => {
    const user = await createUser({ role });
    const jar = await signIn();

    const res = await me({ access_token: jar.access_token });
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.body).toEqual({
      data: {
        user: expect.objectContaining({ id: user.id, role }) as unknown,
      },
    });
  });

  it("answers TOKEN_EXPIRED without clearing cookies when the access cookie is gone", async () => {
    const res = await me({});
    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ error: { code: "TOKEN_EXPIRED" } });
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it("answers TOKEN_EXPIRED for an expired token, keeping the cookies", async () => {
    const user = await createUser();
    const jar = await signIn();
    const now = Math.floor(Date.now() / 1000);
    const expired = await new SignJWT({ sid: sessionIdOf(jar) })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(user.id)
      .setIssuer(JWT_ISSUER)
      .setAudience(JWT_AUDIENCE)
      .setIssuedAt(now - 1000)
      .setExpirationTime(now - 10)
      .sign(authSettings().accessSecret);

    const res = await me({ access_token: expired });
    expect(res.body).toMatchObject({ error: { code: "TOKEN_EXPIRED" } });
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it("rejects a forged or foreign token and clears the cookies", async () => {
    const user = await createUser();
    const jar = await signIn();
    const forged = await new SignJWT({ sid: sessionIdOf(jar) })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(user.id)
      .setIssuer(JWT_ISSUER)
      .setAudience(JWT_AUDIENCE)
      .setExpirationTime("5m")
      .sign(new Uint8Array(32));

    for (const token of [forged, "garbage"]) {
      const res = await me({ access_token: token });
      expect(res.status).toBe(401);
      expect(res.body).toMatchObject({ error: { code: "UNAUTHENTICATED" } });
      expectCookiesCleared(res);
    }
  });

  describe("re-checks the database on every request", () => {
    let jar: Jar;
    beforeEach(async () => {
      await createUser({ role: "admin" });
      jar = await signIn();
      await me({ access_token: jar.access_token }).expect(200);
    });

    it("a revoked session stops working at once", async () => {
      await Session.updateOne(
        { _id: sessionIdOf(jar) },
        { revokedAt: new Date(), revokedReason: "logout" },
      );
      const res = await me({ access_token: jar.access_token });
      expect(res.body).toMatchObject({ error: { code: "SESSION_REVOKED" } });
      expectCookiesCleared(res);
    });

    it("a deleted (expired) session stops working at once", async () => {
      await Session.deleteOne({ _id: sessionIdOf(jar) });
      const res = await me({ access_token: jar.access_token });
      expect(res.body).toMatchObject({ error: { code: "SESSION_REVOKED" } });
    });

    it("a deactivated user is signed out at once", async () => {
      await User.updateOne(
        { email: "person@example.com" },
        { status: "deactivated" },
      );
      const res = await me({ access_token: jar.access_token });
      expect(res.body).toMatchObject({ error: { code: "SESSION_REVOKED" } });
      expectCookiesCleared(res);
    });

    it("a role change shows on the next request", async () => {
      await User.updateOne({ email: "person@example.com" }, { role: "user" });
      const res = await me({ access_token: jar.access_token });
      expect(res.body).toMatchObject({ data: { user: { role: "user" } } });
    });
  });
});

describe("GET /api/v1/auth/csrf", () => {
  it("issues a new token bound to the current session", async () => {
    await createUser();
    const jar = await signIn();
    const res = await request(app)
      .get("/api/v1/auth/csrf")
      .set("Cookie", cookieHeader({ access_token: jar.access_token }));

    expect(res.status).toBe(204);
    const token = setCookies(res).csrf_token!.value;
    expect(token).not.toBe(jar.csrf_token);
    expect(
      isCsrfTokenValid(token, sessionIdOf(jar), authSettings().csrfSecret),
    ).toBe(true);
  });

  it("requires a session", async () => {
    const res = await request(app).get("/api/v1/auth/csrf");
    expect(res.status).toBe(401);
  });
});

describe("CSRF on authenticated state-changing requests", () => {
  const probe = express();
  probe.use(requestId, express.json(), cookieParser(), checkOrigin);
  probe.post("/probe", authenticate, (_req, res) => {
    res.json({ data: { ok: true } });
  });
  probe.use(errorHandler);

  let jar: Jar;
  beforeEach(async () => {
    await createUser();
    await createUser({ email: "other@example.com" });
    jar = await signIn();
  });

  function post(
    headers: Record<string, string>,
    cookies: Record<string, string>,
  ) {
    return request(probe)
      .post("/probe")
      .set({ Origin: APP_ORIGIN, ...headers })
      .set("Cookie", cookieHeader(cookies));
  }

  it("passes with a matching header, cookie and origin", async () => {
    const res = await post({ "X-CSRF-Token": jar.csrf_token }, jar);
    expect(res.status).toBe(200);
  });

  it("rejects a missing header", async () => {
    const res = await post({}, jar);
    expect(res.body).toMatchObject({ error: { code: "CSRF_FAILED" } });
    expect(res.status).toBe(403);
  });

  it("rejects a header that differs from the cookie", async () => {
    const res = await post({ "X-CSRF-Token": `${jar.csrf_token}x` }, jar);
    expect(res.status).toBe(403);
  });

  it("rejects a token issued for another session", async () => {
    const other = await signIn("other@example.com");
    const res = await post(
      { "X-CSRF-Token": other.csrf_token },
      { ...jar, csrf_token: other.csrf_token },
    );
    expect(res.status).toBe(403);
  });

  it("rejects a valid token sent from another origin", async () => {
    const res = await post(
      { "X-CSRF-Token": jar.csrf_token, Origin: "https://evil.example" },
      jar,
    );
    expect(res.status).toBe(403);
  });
});
