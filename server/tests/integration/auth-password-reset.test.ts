// Forgot and reset password (PRD §5).
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createApp } from "../../src/app.js";
import { settleAfterResponse } from "../../src/lib/after-response.js";
import * as mail from "../../src/lib/drivers/mail.js";
import { sha256 } from "../../src/lib/tokens.js";
import { OneTimeToken } from "../../src/modules/auth/one-time-token.model.js";
import { Session } from "../../src/modules/auth/session.model.js";
import { User } from "../../src/modules/users/user.model.js";
import {
  cookieHeader,
  createUser,
  PASSWORD,
  setCookies,
  signIn,
} from "../helpers/auth.js";
import { useTestDb } from "../helpers/db.js";
import {
  clearOutbox,
  lastMailTo,
  resetTokenIn,
  sentMail,
} from "../helpers/mail.js";
import { APP_ORIGIN } from "../setup.js";

useTestDb();
const app = createApp();
afterEach(() => {
  clearOutbox();
  vi.restoreAllMocks();
});

const EMAIL = "person@example.com";
const NEW_PASSWORD = "blue-lantern-42";
const DEAD_LINK = { error: { code: "TOKEN_INVALID_OR_EXPIRED" } };

const post = (path: string, body: object, locale = "en") =>
  request(app)
    .post(`/api/v1/auth/${path}`)
    .set("Origin", APP_ORIGIN)
    .set("Accept-Language", locale)
    .send(body);
const forgot = (email: string, locale?: string) =>
  post("forgot-password", { email }, locale);
const check = (token: string) => post("reset-password/check", { token });
const reset = (token: string, password = NEW_PASSWORD) =>
  post("reset-password", { token, password });

/** Asks for a reset link and returns its token. */
async function resetToken(): Promise<string> {
  await forgot(EMAIL).expect(202);
  await settleAfterResponse();
  return resetTokenIn(lastMailTo(EMAIL));
}

describe("POST /auth/forgot-password", () => {
  it("emails a 30-minute link and stores only its hash", async () => {
    const user = await createUser();
    const before = Date.now();
    const res = await forgot("  Person@Example.com ").expect(202);
    expect(res.body).toEqual({});
    await settleAfterResponse();

    const email = lastMailTo(EMAIL);
    expect(email.subject).toBe("Reset your Vendora password");
    const token = resetTokenIn(email);
    const url = `${APP_ORIGIN}/reset-password?token=${token}`;
    expect(email.text).toContain(url);
    expect(email.html).toContain(`href="${url}"`);
    const stored = await OneTimeToken.findOne({ userId: user._id });
    expect(stored).toMatchObject({ tokenHash: sha256(token), usedAt: null });
    const ttl = stored!.expiresAt.getTime() - before;
    expect(ttl).toBeGreaterThan(29 * 60_000);
    expect(ttl).toBeLessThanOrEqual(30 * 60_000 + 5_000);
  });

  it("writes the email and its link in the page's language", async () => {
    await createUser();
    await forgot(EMAIL, "fa").expect(202);
    await settleAfterResponse();
    expect(lastMailTo(EMAIL).subject).toBe("رمز Vendora را عوض کنید");
    expect(lastMailTo(EMAIL).text).toContain(
      `${APP_ORIGIN}/fa/reset-password?token=`,
    );
  });

  it("answers the same and sends nothing when no account can use it", async () => {
    await createUser({ email: "off@example.com", status: "deactivated" });
    for (const email of ["nobody@example.com", "off@example.com"]) {
      const res = await forgot(email).expect(202);
      expect(res.body).toEqual({});
    }
    await settleAfterResponse();
    expect(sentMail()).toEqual([]);
    expect(await OneTimeToken.countDocuments()).toBe(0);
  });

  it("still answers 202 when the email can't be sent", async () => {
    await createUser();
    vi.spyOn(mail, "sendMail").mockRejectedValue(new Error("SMTP down"));
    await forgot(EMAIL).expect(202);
    await settleAfterResponse();
  });

  it("validates the body and the Origin", async () => {
    await forgot("nope").expect(422);
    await post("forgot-password", { email: EMAIL, extra: 1 }).expect(422);
    await forgot(EMAIL).set("Origin", "https://evil.example").expect(403);
  });

  it("allows 3 an hour per email, account or not", async () => {
    for (let i = 0; i < 3; i += 1) await forgot("Nobody@x.com").expect(202);
    const res = await forgot("nobody@x.com").expect(429);
    expect(res.headers["retry-after"]).toBeTruthy();
  });

  it("allows 10 an hour per IP", async () => {
    for (let i = 0; i < 10; i += 1) await forgot(`p${i}@x.com`).expect(202);
    await forgot("p10@x.com").expect(429);
  });
});

describe("POST /auth/reset-password", () => {
  it("sets the password and signs out everywhere", async () => {
    const user = await createUser();
    const jar = await signIn(app);
    await signIn(app);
    const token = await resetToken();

    const checked = await check(token).expect(200);
    expect(checked.body).toEqual({ data: { email: EMAIL } });
    expect(checked.headers["cache-control"]).toBe("no-store");

    const res = await reset(token).expect(204);
    expect(setCookies(res).access_token?.value).toBe("");
    expect((await User.findById(user._id))?.emailVerifiedAt).toBeInstanceOf(
      Date,
    );
    expect(
      await Session.countDocuments({ revokedReason: "password_changed" }),
    ).toBe(2);
    expect(await Session.countDocuments({ revokedAt: null })).toBe(0);
    await request(app)
      .get("/api/v1/me")
      .set("Cookie", cookieHeader({ access_token: jar.access_token }))
      .expect(401);

    await post("login", { email: EMAIL, password: PASSWORD }).expect(401);
    await signIn(app, EMAIL, NEW_PASSWORD);
  });

  it("gives a Google-only account its first password", async () => {
    await createUser({ passwordHash: null });
    await reset(await resetToken()).expect(204);
    await signIn(app, EMAIL, NEW_PASSWORD);
  });

  it("works once", async () => {
    await createUser();
    const token = await resetToken();
    await reset(token).expect(204);
    expect((await check(token).expect(404)).body).toMatchObject(DEAD_LINK);
    const again = await reset(token, "other-lantern-43").expect(404);
    expect(again.body).toMatchObject(DEAD_LINK);
  });

  it("only one of two concurrent resets wins", async () => {
    await createUser();
    const token = await resetToken();
    const results = await Promise.all([
      reset(token),
      reset(token, "other-lantern-43"),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([204, 404]);
  });

  it("refuses a replaced, expired, unknown or mangled link", async () => {
    await createUser();
    const first = await resetToken();
    const second = await resetToken();
    await check(first).expect(404);
    await check(second).expect(200);
    await OneTimeToken.updateMany(
      {},
      { $set: { expiresAt: new Date(Date.now() - 1000) } },
    );
    for (const token of [first, second, "A".repeat(43), "short", ""]) {
      await check(token).expect(404);
      await reset(token).expect(404);
    }
  });

  it("refuses the link once the account is deactivated", async () => {
    const user = await createUser();
    const token = await resetToken();
    await User.updateOne({ _id: user._id }, { status: "deactivated" });
    await check(token).expect(404);
    await reset(token).expect(404);
  });

  it("applies the password policy and keeps the link usable", async () => {
    await createUser();
    const token = await resetToken();
    for (const password of ["short1", "Password1", "a1".repeat(65)]) {
      const res = await reset(token, password).expect(422);
      expect(res.body).toHaveProperty("error.details.fields.password");
    }
    await reset(token).expect(204);
  });

  it("is Origin-checked and refuses unknown keys", async () => {
    await reset("x").set("Origin", "https://evil.example").expect(403);
    const body = { token: "x", password: NEW_PASSWORD, role: "admin" };
    await post("reset-password", body).expect(422);
  });

  it("allows 20 checks and resets per 15 minutes per IP", async () => {
    for (let i = 0; i < 10; i += 1) {
      await check("x").expect(404);
      await reset("x").expect(404);
    }
    await check("x").expect(429);
    await reset("x").expect(429);
  });
});
