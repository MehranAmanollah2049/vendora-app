import argon2 from "argon2";
import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import { needsRehash } from "../../src/lib/password.js";
import { sha256 } from "../../src/lib/tokens.js";
import { CodeChallenge } from "../../src/modules/auth/code-challenge.model.js";
import { Session } from "../../src/modules/auth/session.model.js";
import { User } from "../../src/modules/users/user.model.js";
import {
  createUser,
  PASSWORD,
  setCookies,
  startSignIn,
  verifyCode,
} from "../helpers/auth.js";
import { useTestDb } from "../helpers/db.js";
import { clearOutbox, sentMail } from "../helpers/mail.js";
import { APP_ORIGIN } from "../setup.js";

useTestDb();
const app = createApp();
afterEach(clearOutbox);

function login(body: unknown, origin: string | null = APP_ORIGIN) {
  const req = request(app).post("/api/v1/auth/login");
  if (origin) req.set("Origin", origin);
  return req.send(body as object);
}

/** Both steps, the second sent with `userAgent`. */
async function signInWithCode(email: string, userAgent = "Test") {
  const { challenge, code } = await startSignIn(app, email);
  return verifyCode(app, challenge, code).set("User-Agent", userAgent);
}

const GENERIC = {
  code: "INVALID_CREDENTIALS",
  message: "Invalid email or password",
};

describe("POST /api/v1/auth/login", () => {
  it("answers a correct password with a challenge, never a Session or a token", async () => {
    await createUser({ email: "ana@example.com" });
    const res = await login({ email: "ana@example.com", password: PASSWORD });

    expect(res.status).toBe(202);
    expect(res.headers["cache-control"]).toBe("no-store");
    const body = res.body as { data: { challenge: Record<string, unknown> } };
    expect(Object.keys(body.data)).toEqual(["challenge"]);
    expect(body.data.challenge).toMatchObject({
      purpose: "sign_in",
      email: "ana@example.com",
      attemptsLeft: 5,
      resendsLeft: 3,
    });
    const cookies = setCookies(res);
    expect(Object.keys(cookies)).toEqual(["code_challenge"]);
    expect(JSON.stringify(res.body)).not.toContain(
      cookies.code_challenge!.value,
    );
    expect(await Session.countDocuments()).toBe(0);
    expect(
      (await User.findOne({ email: "ana@example.com" }))?.lastLoginAt,
    ).toBeNull();
  });

  it("sets the code_challenge cookie with the PRD §5.13 flags", async () => {
    await createUser();
    const res = await login({
      email: "person@example.com",
      password: PASSWORD,
    });
    expect(setCookies(res).code_challenge?.attributes).toMatchObject({
      httponly: true,
      samesite: "Strict",
      path: "/api/v1/auth",
      "max-age": "1800",
    });
    expect(setCookies(res).code_challenge?.attributes.secure).toBeUndefined();
  });

  it("signs in with the code and returns the public user, never a token", async () => {
    const user = await createUser({ email: "ana@example.com" });
    const res = await signInWithCode("ana@example.com");

    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("no-store");
    const body = res.body as { data: { user: Record<string, unknown> } };
    expect(Object.keys(body.data)).toEqual(["user"]);
    expect(body.data.user).toMatchObject({
      id: user.id,
      name: "Test Person",
      email: "ana@example.com",
      role: "user",
      storeId: null,
      avatarUrl: null,
      locale: "en",
    });
    expect(Object.keys(body.data.user).sort()).toEqual([
      "avatarUrl",
      "createdAt",
      "email",
      "id",
      "locale",
      "name",
      "role",
      "storeId",
    ]);
    const cookies = setCookies(res);
    expect(JSON.stringify(res.body)).not.toContain(cookies.access_token!.value);
    expect(JSON.stringify(res.body)).not.toContain(
      cookies.refresh_token!.value,
    );
  });

  it("sets the three cookies with the PRD §5.1 flags (http dev mode)", async () => {
    await createUser();
    const res = await signInWithCode("person@example.com");
    const cookies = setCookies(res);
    // The challenge is over: its cookie is cleared.
    expect(cookies.code_challenge?.value).toBe("");
    delete cookies.code_challenge;

    expect(cookies.access_token?.attributes).toMatchObject({
      httponly: true,
      samesite: "Lax",
      path: "/",
      "max-age": "900",
    });
    expect(cookies.refresh_token?.attributes).toMatchObject({
      httponly: true,
      samesite: "Strict",
      path: "/api/v1/auth",
    });
    expect(cookies.refresh_token?.attributes.expires).toBeDefined();
    expect(cookies.csrf_token?.attributes).toMatchObject({
      samesite: "Lax",
      path: "/",
    });
    expect(cookies.csrf_token?.attributes.httponly).toBeUndefined();
    for (const cookie of Object.values(cookies)) {
      // COOKIE_SECURE=false in tests: no Secure flag, no Domain.
      expect(cookie.attributes.secure).toBeUndefined();
      expect(cookie.attributes.domain).toBeUndefined();
    }
  });

  it("creates a session holding only a hash of the refresh secret", async () => {
    const user = await createUser();
    const res = await signInWithCode(
      "person@example.com",
      "Mozilla/5.0 (Windows NT 10.0) Chrome/140.0 Safari/537.36",
    );
    const refresh = setCookies(res).refresh_token!.value;
    const [sessionId, secret] = refresh.split(".");

    const session = await Session.findById(sessionId);
    expect(session?.userId.equals(user._id)).toBe(true);
    expect(session?.refreshTokenHash).toBe(sha256(secret!));
    expect(session?.deviceLabel).toBe("Chrome on Windows");
    expect(session?.revokedAt).toBeNull();
    const days = (session!.expiresAt.getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(6.9);
    expect(days).toBeLessThanOrEqual(7);

    const updated = await User.findById(user.id);
    expect(updated?.lastLoginAt).toBeInstanceOf(Date);
  });

  it("matches the email case- and space-insensitively", async () => {
    await createUser({ email: "ana@example.com" });
    const res = await login({
      email: "  ANA@Example.com ",
      password: PASSWORD,
    });
    expect(res.status).toBe(202);
  });

  it("upgrades a hash made with old argon2 parameters", async () => {
    const oldHash = await argon2.hash(PASSWORD, { type: argon2.argon2id });
    const user = await createUser({ passwordHash: oldHash });
    expect(needsRehash(oldHash)).toBe(true);

    await login({ email: "person@example.com", password: PASSWORD }).expect(
      202,
    );

    const updated = await User.findById(user.id);
    expect(updated?.passwordHash).not.toBe(oldHash);
    expect(needsRehash(updated!.passwordHash!)).toBe(false);
  });

  describe("gives one generic answer, with no cookies, when sign-in fails", () => {
    const cases: [string, () => Promise<unknown>, string][] = [
      ["wrong password", () => createUser(), "Wrong-password-1"],
      ["unknown email", () => Promise.resolve(), PASSWORD],
      [
        "Google-only account",
        () => createUser({ passwordHash: null }),
        PASSWORD,
      ],
      [
        "deactivated account",
        () => createUser({ status: "deactivated" }),
        PASSWORD,
      ],
    ];

    it.each(cases)("%s", async (_name, arrange, password) => {
      await arrange();
      const res = await login({ email: "person@example.com", password });
      expect(res.status).toBe(401);
      expect((res.body as { error: object }).error).toMatchObject(GENERIC);
      expect(res.headers["set-cookie"]).toBeUndefined();
      expect(await Session.countDocuments()).toBe(0);
      expect(await CodeChallenge.countDocuments()).toBe(0);
      expect(sentMail()).toHaveLength(0);
    });
  });

  it("rejects malformed input with 422 and per-field messages", async () => {
    const res = await login({ email: "not-an-email", extra: 1 });
    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({
      error: {
        code: "VALIDATION_ERROR",
        details: {
          fields: {
            email: "Enter a valid email",
            password: "Enter your password",
            extra: "Unknown field",
          },
        },
      },
    });
  });

  it("caps the password at 128 characters", async () => {
    const res = await login({
      email: "a@example.com",
      password: "x".repeat(129),
    });
    expect(res.status).toBe(422);
  });

  describe("Origin check (no CSRF token needed, but the origin is)", () => {
    it.each([
      ["missing", null],
      ["another site", "https://evil.example"],
      ["the API's own origin", "http://localhost:4000"],
    ])("rejects an Origin that is %s", async (_name, origin) => {
      await createUser();
      const res = await login(
        { email: "person@example.com", password: PASSWORD },
        origin,
      );
      expect(res.status).toBe(403);
      expect(res.body).toMatchObject({ error: { code: "CSRF_FAILED" } });
    });

    it("falls back to Referer when Origin is absent", async () => {
      await createUser();
      const res = await login(
        { email: "person@example.com", password: PASSWORD },
        null,
      ).set("Referer", `${APP_ORIGIN}/login?returnTo=%2Fproducts`);
      expect(res.status).toBe(202);
    });
  });
});
