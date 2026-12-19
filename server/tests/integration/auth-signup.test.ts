// Anyone can sign up as a `user`, confirmed with an emailed code (PRD §5).
import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import { CodeChallenge } from "../../src/modules/auth/code-challenge.model.js";
import { Session } from "../../src/modules/auth/session.model.js";
import { User } from "../../src/modules/users/user.model.js";
import type { UserStatus } from "../../src/modules/users/user.types.js";
import {
  cookieHeader,
  createUser,
  setCookies,
  startSignIn,
  verifyCode,
} from "../helpers/auth.js";
import { useTestDb } from "../helpers/db.js";
import { clearOutbox, codeIn, lastMailTo, sentMail } from "../helpers/mail.js";
import { APP_ORIGIN } from "../setup.js";

useTestDb();
const app = createApp();
afterEach(clearOutbox);

const EMAIL = "new.person@example.com";
const PASSWORD = "granite-otter-42";
const BODY = { name: "New Person", email: EMAIL, password: PASSWORD };

function signup(body: Record<string, unknown> = BODY, locale = "en") {
  return request(app)
    .post("/api/v1/auth/signup")
    .set("Origin", APP_ORIGIN)
    .set("Accept-Language", locale)
    .send(body);
}

function getCode(challenge: string) {
  return request(app)
    .get("/api/v1/auth/code")
    .set("Cookie", cookieHeader({ code_challenge: challenge }));
}

function resend(challenge: string) {
  return request(app)
    .post("/api/v1/auth/code/resend")
    .set("Origin", APP_ORIGIN)
    .set("Cookie", cookieHeader({ code_challenge: challenge }))
    .send();
}

const challengeOf = (res: request.Response) =>
  setCookies(res).code_challenge!.value;

const allowResend = () =>
  CodeChallenge.updateMany(
    {},
    { $set: { lastSentAt: new Date(Date.now() - 61_000) } },
  );

/** The parts of a 202 that must not depend on whether the email is free. */
function shapeOf(res: request.Response) {
  const { challenge } = (
    res.body as { data: { challenge: Record<string, unknown> } }
  ).data;
  const cookie = setCookies(res).code_challenge!;
  // `expires` is `max-age` as a clock time: two answers can straddle a second.
  const { expires: _expires, ...attributes } = cookie.attributes;
  return {
    status: res.status,
    cacheControl: res.headers["cache-control"],
    keys: Object.keys(challenge),
    purpose: challenge.purpose,
    attemptsLeft: challenge.attemptsLeft,
    resendsLeft: challenge.resendsLeft,
    cookie: { ...attributes, length: cookie.value.length },
  };
}

describe("POST /auth/signup", () => {
  it("creates no User before the code, then signs in the new user", async () => {
    const res = await signup(BODY).expect(202);
    expect(res.body).toMatchObject({
      data: {
        challenge: {
          purpose: "sign_up",
          email: EMAIL,
          attemptsLeft: 5,
          resendsLeft: 3,
        },
      },
    });
    expect(await User.countDocuments()).toBe(0);
    expect(await Session.countDocuments()).toBe(0);
    const stored = await CodeChallenge.findOne().lean();
    expect(JSON.stringify(stored)).not.toContain(PASSWORD);

    const mail = lastMailTo(EMAIL);
    const code = codeIn(mail);
    expect(mail.subject).toBe(`${code} is your Vendora sign-up code`);

    const done = await verifyCode(app, challengeOf(res), code).expect(200);
    expect(done.body).toMatchObject({
      data: {
        user: { name: "New Person", email: EMAIL, role: "user", storeId: null },
      },
    });
    const user = await User.findOne({ email: EMAIL });
    expect(user?.status).toBe("active");
    expect(user?.emailVerifiedAt).toBeInstanceOf(Date);
    expect(user?.lastLoginAt).toBeInstanceOf(Date);
    expect(await Session.countDocuments({ userId: user!._id })).toBe(1);
    const { access_token, code_challenge } = setCookies(done);
    expect(code_challenge?.value).toBe("");
    await request(app)
      .get("/api/v1/me")
      .set("Cookie", cookieHeader({ access_token: access_token!.value }))
      .expect(200);

    // The new password signs in.
    await startSignIn(app, EMAIL, PASSWORD);
  });

  it("writes the email in the page's language", async () => {
    await signup(BODY, "fa").expect(202);
    expect(lastMailTo(EMAIL).subject).toMatch(/^کد ثبت‌نام شما در Vendora/);
  });

  it("trims and lowercases the email", async () => {
    await signup({ ...BODY, email: "  New.Person@Example.COM " }).expect(202);
    expect(lastMailTo(EMAIL)).toBeTruthy();
  });

  it.each([
    ["name", { name: "A" }],
    ["email", { email: "nope" }],
    ["password", { password: "short1" }],
    ["password", { password: "granite-otter" }],
    ["password", { email: "ana99@x.com", password: "Ana99@x.com" }],
    ["password", { password: "Password1" }],
    ["password", { password: undefined }],
    // Sign-up only ever makes a user.
    ["role", { role: "admin" }],
    ["storeId", { storeId: "507f1f77bcf86cd799439011" }],
  ])("refuses a bad %s: %j", async (field, change) => {
    const res = await signup({ ...BODY, ...change }).expect(422);
    const { error } = res.body as {
      error: { details: { fields: Record<string, string> } };
    };
    expect(Object.keys(error.details.fields)).toEqual([field]);
    expect(await CodeChallenge.countDocuments()).toBe(0);
    expect(sentMail()).toHaveLength(0);
  });

  it("is Origin-checked", async () => {
    await signup().set("Origin", "https://evil.example").expect(403);
  });
});

describe("sign-up with a taken email", () => {
  it.each<UserStatus>(["active", "deactivated"])(
    "answers like a free email and tells the %s owner",
    async (status) => {
      const free = await signup({ ...BODY, email: "free@example.com" });
      clearOutbox();
      await createUser({ email: EMAIL, status });

      const res = await signup().expect(202);
      expect(shapeOf(res)).toEqual(shapeOf(free));

      expect(sentMail()).toHaveLength(1);
      const mail = lastMailTo(EMAIL);
      expect(mail.subject).toBe("You already have a Vendora account");
      expect(mail.text).toContain(`${APP_ORIGIN}/login`);
      expect(() => codeIn(mail)).toThrow();
    },
  );

  it("can never be confirmed, with the same wrong-code answers", async () => {
    await createUser({ email: EMAIL });
    const challenge = challengeOf(await signup().expect(202));
    for (let left = 4; left >= 1; left -= 1) {
      const res = await verifyCode(app, challenge, "123456").expect(401);
      expect(res.body).toMatchObject({
        error: { code: "CODE_INVALID", details: { attemptsLeft: left } },
      });
    }
    const last = await verifyCode(app, challenge, "123456").expect(401);
    expect(last.body).toMatchObject({ error: { code: "CODE_EXPIRED" } });
    expect(await Session.countDocuments()).toBe(0);
  });

  it("resends nothing, but answers like a real resend", async () => {
    await createUser({ email: EMAIL });
    const challenge = challengeOf(await signup().expect(202));
    clearOutbox();
    await allowResend();
    const res = await resend(challenge).expect(202);
    expect(res.body).toMatchObject({
      data: { challenge: { purpose: "sign_up", resendsLeft: 2 } },
    });
    expect(sentMail()).toHaveLength(0);
  });

  it("never touches the owner's sign-in: its code or its email limit", async () => {
    await createUser({ email: EMAIL });
    const { challenge, code } = await startSignIn(app, EMAIL);
    for (let i = 0; i < 3; i += 1) {
      const started = challengeOf(await signup().expect(202));
      await allowResend();
      await resend(started);
    }
    await verifyCode(app, challenge, code).expect(200);
    await startSignIn(app, EMAIL);
  });

  it("ends when the email gets an account meanwhile", async () => {
    const res = await signup().expect(202);
    const code = codeIn(lastMailTo(EMAIL));
    await createUser({ email: EMAIL });
    const done = await verifyCode(app, challengeOf(res), code).expect(401);
    expect(done.body).toMatchObject({ error: { code: "CODE_EXPIRED" } });
    expect(await User.countDocuments()).toBe(1);
    expect(await Session.countDocuments()).toBe(0);
  });
});

describe("sign-up codes and limits", () => {
  it("resends a code that replaces the old one", async () => {
    const challenge = challengeOf(await signup().expect(202));
    await allowResend();
    await resend(challenge).expect(202);
    expect(sentMail()).toHaveLength(2);
    const mail = lastMailTo(EMAIL);
    expect(mail.subject).toContain("sign-up code");
    await verifyCode(app, challenge, codeIn(mail)).expect(200);
  });

  it.each([false, true])(
    "a new sign-up ends the earlier one (taken: %s)",
    async (taken) => {
      if (taken) await createUser({ email: EMAIL });
      const first = challengeOf(await signup().expect(202));
      const second = challengeOf(await signup().expect(202));
      await getCode(first).expect(404);
      await getCode(second).expect(200);
    },
  );

  it.each([false, true])(
    "allows 3 an hour per email (taken: %s)",
    async (taken) => {
      if (taken) await createUser({ email: EMAIL });
      for (let i = 0; i < 3; i += 1) await signup().expect(202);
      const res = await signup().expect(429);
      expect(res.headers["retry-after"]).toBeTruthy();
    },
  );

  it("allows 10 an hour per IP", async () => {
    for (let i = 0; i < 10; i += 1) {
      await signup({ ...BODY, email: `p${i}@example.com` }).expect(202);
    }
    await signup({ ...BODY, email: "p10@example.com" }).expect(429);
  });
});
