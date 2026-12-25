// Two-factor sign-in with an authenticator app, recovery codes, and the
// check before sensitive actions (PRD §5). Only `Date` is faked, so each
// test can step the app's 30-second clock.
import { randomUUID } from "node:crypto";

import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createApp } from "../../src/app.js";
import { settleAfterResponse } from "../../src/lib/after-response.js";
import { totpCode, totpStep } from "../../src/lib/totp.js";
import { Session } from "../../src/modules/auth/session.model.js";
import { Notification } from "../../src/modules/notifications/notification.model.js";
import { User } from "../../src/modules/users/user.model.js";
import {
  cookieHeader,
  createUser,
  PASSWORD,
  sessionIdOf,
  setCookies,
  signIn,
  type Jar,
} from "../helpers/auth.js";
import { useTestDb } from "../helpers/db.js";
import { clearOutbox, sentMail } from "../helpers/mail.js";
import { APP_ORIGIN } from "../setup.js";

useTestDb();
const app = createApp();
const EMAIL = "person@example.com";

type Res = { body: unknown };
const dataOf = <T>(res: Res) => (res.body as { data: T }).data;
const errorOf = (res: Res) =>
  (res.body as { error: { code: string; details: Record<string, unknown> } })
    .error;

function call(
  jar: Partial<Jar>,
  method: "get" | "post" | "patch",
  path: string,
) {
  const req = request(app)
    [method](`/api/v1${path}`)
    .set("Origin", APP_ORIGIN)
    .set("Cookie", cookieHeader(jar));
  return jar.csrf_token ? req.set("X-CSRF-Token", jar.csrf_token) : req;
}

/** The middle of a 30 s step, so a request never crosses into the next. */
beforeEach(() => {
  vi.useFakeTimers({
    toFake: ["Date"],
    now: Math.floor(Date.now() / 30_000) * 30_000 + 15_000,
  });
});
afterEach(() => vi.useRealTimers());
const nextStep = () => vi.setSystemTime(Date.now() + 30_000);
const appCode = (secret: string) => totpCode(secret, totpStep(new Date()));

/** Signs in, turns 2FA on; returns the secret and the recovery codes. */
async function withTwoFactor() {
  await createUser();
  const jar = await signIn(app);
  const setup = await call(jar, "post", "/me/two-factor/setup").expect(200);
  const { secret, uri } = dataOf<{ secret: string; uri: string }>(setup);
  expect(uri).toContain(`secret=${secret}`);

  await call(jar, "post", "/me/two-factor")
    .send({ code: "000000" })
    .expect(422);
  const on = await call(jar, "post", "/me/two-factor")
    .send({ code: appCode(secret) })
    .expect(200);
  const { recoveryCodes } = dataOf<{ recoveryCodes: string[] }>(on);
  nextStep();
  clearOutbox();
  return { jar, secret, recoveryCodes };
}

async function passwordStep() {
  const res = await request(app)
    .post("/api/v1/auth/login")
    .set("Origin", APP_ORIGIN)
    .send({ email: EMAIL, password: PASSWORD })
    .expect(202);
  return { res, challenge: setCookies(res).code_challenge!.value };
}

const verify = (challenge: string, path: string, body: object) =>
  request(app)
    .post(`/api/v1/auth/code/${path}`)
    .set("Origin", APP_ORIGIN)
    .set("Cookie", cookieHeader({ code_challenge: challenge }))
    .send(body);

const jarOf = (res: request.Response): Jar => {
  const c = setCookies(res);
  return {
    access_token: c.access_token!.value,
    refresh_token: c.refresh_token!.value,
    csrf_token: c.csrf_token!.value,
  };
};

describe("turning it on", () => {
  it("keeps the secret sealed and only hashes of 10 recovery codes", async () => {
    const { secret, recoveryCodes, jar } = await withTwoFactor();
    expect(recoveryCodes).toHaveLength(10);
    expect(recoveryCodes[0]).toMatch(/^[a-z2-7]{5}-[a-z2-7]{5}$/);
    const stored = (await User.findOne({ email: EMAIL }).lean())!.twoFactor!;
    expect(stored.secret).not.toContain(secret);
    expect(stored.recoveryCodes).not.toContain(recoveryCodes[0]);
    expect(stored.enabledAt).toBeInstanceOf(Date);

    const security = await call(jar, "get", "/me/security").expect(200);
    expect(dataOf(security)).toMatchObject({
      twoFactor: { recoveryCodesLeft: 10 },
      verification: { methods: ["app", "recovery"] },
    });
    // Already on: a new setup is refused, so the secret can't be swapped.
    await call(jar, "post", "/me/verify")
      .send({ code: appCode(secret) })
      .expect(200);
    await call(jar, "post", "/me/two-factor/setup").expect(409);
  });
});

describe("signing in with 2FA on", () => {
  it("asks for the app code instead of emailing one, and a code works once", async () => {
    const { secret } = await withTwoFactor();
    const { res, challenge } = await passwordStep();
    expect(dataOf<{ challenge: object }>(res).challenge).toMatchObject({
      purpose: "two_factor",
      resendsLeft: 0,
    });
    expect(sentMail()).toHaveLength(0);
    await request(app)
      .post("/api/v1/auth/code/resend")
      .set("Origin", APP_ORIGIN)
      .set("Cookie", cookieHeader({ code_challenge: challenge }))
      .expect(409);

    const code = appCode(secret);
    const ok = await verify(challenge, "verify", { code }).expect(200);
    const session = await Session.findById(sessionIdOf(jarOf(ok)));
    expect(session?.verifiedAt).toBeInstanceOf(Date);

    // The same code again, on a new challenge: already spent.
    const again = await passwordStep();
    const replay = await verify(again.challenge, "verify", { code }).expect(
      401,
    );
    expect(errorOf(replay).code).toBe("CODE_INVALID");
  });

  it("lets a recovery code in once, and tells the owner", async () => {
    const { recoveryCodes } = await withTwoFactor();
    const code = recoveryCodes[3]!.toUpperCase().replace("-", " ");
    const { challenge } = await passwordStep();
    await verify(challenge, "recovery", { recoveryCode: code }).expect(200);

    const again = await passwordStep();
    await verify(again.challenge, "recovery", { recoveryCode: code }).expect(
      401,
    );
    await settleAfterResponse();
    expect(
      await Notification.findOne({ type: "two_factor.recovery_used" }).lean(),
    ).toMatchObject({ params: { left: 9 } });
  });

  it("ends the challenge after 5 wrong codes", async () => {
    await withTwoFactor();
    const { challenge } = await passwordStep();
    for (let i = 0; i < 4; i++) {
      await verify(challenge, "verify", { code: "000000" }).expect(401);
    }
    const last = await verify(challenge, "verify", { code: "000000" });
    expect(errorOf(last).code).toBe("CODE_EXPIRED");
  });
});

describe("the check before sensitive actions", () => {
  it("asks again after 5 minutes, but never for the language", async () => {
    const { jar, secret } = await withTwoFactor();
    // Turning 2FA on clears earlier checks (owner, 2026-12-25): a change
    // right after asks for the new app's code.
    await call(jar, "patch", "/me").send({ name: "Ada" }).expect(403);

    vi.setSystemTime(Date.now() + 6 * 60_000);
    const asked = await call(jar, "patch", "/me")
      .send({ name: "Bo" })
      .expect(403);
    expect(errorOf(asked)).toMatchObject({
      code: "VERIFICATION_REQUIRED",
      details: { methods: ["app", "recovery"] },
    });
    await call(jar, "patch", "/me").send({ locale: "fa" }).expect(200);
    // Signing other devices out is checked too (owner, 2026-12-25).
    await call(jar, "post", "/auth/logout-all").expect(403);
    await call(jar, "post", "/wallet/deposits")
      .set("Idempotency-Key", randomUUID())
      .send({ amount: 2500 })
      .expect(403);

    await call(jar, "post", "/me/verify").send({ code: "000000" }).expect(422);
    const passed = await call(jar, "post", "/me/verify")
      .send({ code: appCode(secret) })
      .expect(200);
    expect(dataOf<{ verifiedUntil: string }>(passed).verifiedUntil).toBe(
      new Date(Date.now() + 5 * 60_000).toISOString(),
    );
    await call(jar, "patch", "/me").send({ name: "Bo" }).expect(200);
  });

  it("takes a recovery code, and turning 2FA off goes back to the emailed code", async () => {
    const { jar, recoveryCodes } = await withTwoFactor();
    vi.setSystemTime(Date.now() + 6 * 60_000);
    await call(jar, "post", "/me/two-factor/disable").expect(403);
    await call(jar, "post", "/me/verify/recovery")
      .send({ recoveryCode: recoveryCodes[0] })
      .expect(200);
    await call(jar, "post", "/me/two-factor/disable").expect(204);

    await passwordStep();
    expect(sentMail().map((m) => m.to)).toEqual([EMAIL]);
    await settleAfterResponse();
    const types = (await Notification.find({ category: "security" }).lean())
      .map((n) => n.type)
      .filter((t) => t !== "session.created");
    expect(types).toEqual([
      "two_factor.enabled",
      "two_factor.recovery_used",
      "two_factor.disabled",
    ]);
  });

  it("makes new recovery codes and the old ones stop working", async () => {
    const { jar, secret, recoveryCodes } = await withTwoFactor();
    await call(jar, "post", "/me/verify")
      .send({ code: appCode(secret) })
      .expect(200);
    const res = await call(jar, "post", "/me/two-factor/recovery-codes").expect(
      200,
    );
    const fresh = dataOf<{ recoveryCodes: string[] }>(res).recoveryCodes;
    expect(fresh).toHaveLength(10);
    const { challenge } = await passwordStep();
    await verify(challenge, "recovery", {
      recoveryCode: recoveryCodes[0],
    }).expect(401);
    await verify(challenge, "recovery", { recoveryCode: fresh[0] }).expect(200);
  });

  it("never asks an account without 2FA or a passkey", async () => {
    await createUser();
    const jar = await signIn(app);
    await Session.updateOne({}, { $set: { verifiedAt: null } });
    await call(jar, "patch", "/me").send({ name: "Ada" }).expect(200);
    await call(jar, "post", "/me/verify").send({ code: "123456" }).expect(422);
  });
});
