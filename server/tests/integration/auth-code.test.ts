// Every password sign-in ends with a Sign-in code (PRD §5).
import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import { CodeChallenge } from "../../src/modules/auth/code-challenge.model.js";
import { Session } from "../../src/modules/auth/session.model.js";
import { User } from "../../src/modules/users/user.model.js";
import type { Role } from "../../src/modules/users/user.types.js";
import {
  cookieHeader,
  createUser,
  PASSWORD,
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

const EMAIL = "person@example.com";

type Challenge = {
  purpose: string;
  email: string;
  codeExpiresAt: string;
  resendAvailableAt: string;
  attemptsLeft: number;
  resendsLeft: number;
};

function getCode(challenge?: string) {
  const req = request(app).get("/api/v1/auth/code");
  if (challenge) req.set("Cookie", cookieHeader({ code_challenge: challenge }));
  return req;
}

function resend(challenge?: string) {
  const req = request(app)
    .post("/api/v1/auth/code/resend")
    .set("Origin", APP_ORIGIN);
  if (challenge) req.set("Cookie", cookieHeader({ code_challenge: challenge }));
  return req.send();
}

/** A 6-digit code that isn't `code`. */
const wrongFor = (code: string) => (code === "000000" ? "111111" : "000000");

/** Moves the challenge's clock back, as if `seconds` had passed. */
async function age(seconds: number) {
  const ms = seconds * 1000;
  const challenge = await CodeChallenge.findOne({ usedAt: null });
  await CodeChallenge.updateOne(
    { _id: challenge!._id },
    {
      $set: {
        lastSentAt: new Date(challenge!.lastSentAt.getTime() - ms),
        codeExpiresAt: new Date(challenge!.codeExpiresAt.getTime() - ms),
        expiresAt: new Date(challenge!.expiresAt.getTime() - ms),
      },
    },
  );
}

describe("two-step sign-in", () => {
  it.each<Role>(["admin", "user"])(
    "signs in a %s with the emailed code",
    async (role) => {
      const user = await createUser({ role });
      const { challenge, code } = await startSignIn(app);

      const mail = lastMailTo(EMAIL);
      expect(mail.subject).toBe(`${code} is your Vendora sign-in code`);
      expect(mail.text).toContain("expires in 10 minutes");
      expect(await Session.countDocuments()).toBe(0);

      const res = await verifyCode(app, challenge, code).expect(200);
      expect(
        (res.body as { data: { user: { id: string } } }).data.user.id,
      ).toBe(user.id);
      const cookies = setCookies(res);
      expect(cookies.access_token?.value).toBeTruthy();
      expect(cookies.code_challenge?.value).toBe("");
      expect(await Session.countDocuments({ userId: user._id })).toBe(1);
      expect((await User.findById(user._id))?.lastLoginAt).toBeInstanceOf(Date);

      // Single use.
      const again = await verifyCode(app, challenge, code).expect(401);
      expect(again.body).toMatchObject({ error: { code: "CODE_EXPIRED" } });
    },
  );

  it("writes the email in the page's language and remembers it", async () => {
    const user = await createUser();
    const res = await request(app)
      .post("/api/v1/auth/login")
      .set("Origin", APP_ORIGIN)
      .set("Accept-Language", "fa")
      .send({ email: EMAIL, password: PASSWORD })
      .expect(202);
    const mail = lastMailTo(EMAIL);
    expect(mail.html).toContain('lang="fa" dir="rtl"');
    const persian = /^([۰-۹]{6})$/m.exec(mail.text)![1]!;
    const digits = [...persian]
      .map((d) => String(d.charCodeAt(0) - 0x06f0))
      .join("");

    await verifyCode(app, setCookies(res).code_challenge!.value, digits)
      .set("Accept-Language", "fa")
      .expect(200);
    expect((await User.findById(user._id))?.locale).toBe("fa");
  });

  it("stores only hashes of the challenge id and the code", async () => {
    await createUser();
    const { challenge, code } = await startSignIn(app);
    const stored = await CodeChallenge.findOne().lean();
    expect(JSON.stringify(stored)).not.toContain(challenge);
    expect(JSON.stringify(stored)).not.toContain(`"${code}"`);
    expect(stored).toMatchObject({ purpose: "sign_in", email: EMAIL });
  });

  it("answers CODE_EXPIRED without a challenge cookie or with an unknown one", async () => {
    for (const challenge of [undefined, "made-up"]) {
      const res = await verifyCode(app, challenge, "123456").expect(401);
      expect(res.body).toMatchObject({ error: { code: "CODE_EXPIRED" } });
    }
  });

  it("validates the code", async () => {
    await createUser();
    const { challenge } = await startSignIn(app);
    for (const code of ["12345", "1234567", "abcdef"]) {
      const res = await verifyCode(app, challenge, code).expect(422);
      expect(res.body).toMatchObject({
        error: { details: { fields: { code: "Enter the 6-digit code" } } },
      });
    }
    // Invalid input spends no try.
    const res = await getCode(challenge).expect(200);
    expect(
      (res.body as { data: { challenge: Challenge } }).data.challenge
        .attemptsLeft,
    ).toBe(5);
  });

  it("is Origin-checked like login", async () => {
    await createUser();
    const { challenge, code } = await startSignIn(app);
    await request(app)
      .post("/api/v1/auth/code/verify")
      .set("Cookie", cookieHeader({ code_challenge: challenge }))
      .send({ code })
      .expect(403);
  });

  it("counts wrong codes down, then ends the challenge with CODE_EXPIRED", async () => {
    await createUser();
    const { challenge, code } = await startSignIn(app);
    for (const left of [4, 3, 2, 1]) {
      const res = await verifyCode(app, challenge, wrongFor(code)).expect(401);
      expect(res.body).toMatchObject({
        error: { code: "CODE_INVALID", details: { attemptsLeft: left } },
      });
    }
    const fifth = await verifyCode(app, challenge, wrongFor(code)).expect(401);
    expect(fifth.body).toMatchObject({ error: { code: "CODE_EXPIRED" } });
    expect(setCookies(fifth).code_challenge?.value).toBe("");

    // Even the right code is dead now; a fresh start works.
    await verifyCode(app, challenge, code).expect(401);
    await getCode(challenge).expect(404);
    const next = await startSignIn(app);
    await verifyCode(app, next.challenge, next.code).expect(200);
  });

  it("refuses parallel guesses beyond the tries left", async () => {
    await createUser();
    const { challenge, code } = await startSignIn(app);
    const results = await Promise.all(
      Array.from({ length: 8 }, () =>
        verifyCode(app, challenge, wrongFor(code)),
      ),
    );
    const codes = results.map(
      (r) => (r.body as { error: { code: string } }).error.code,
    );
    expect(codes.filter((c) => c === "CODE_INVALID")).toHaveLength(4);
    expect((await CodeChallenge.findOne())?.attempts).toBe(5);
  });

  it("refuses an expired code", async () => {
    await createUser();
    const { challenge, code } = await startSignIn(app);
    await age(10 * 60 + 1);
    const res = await verifyCode(app, challenge, code).expect(401);
    expect(res.body).toMatchObject({ error: { code: "CODE_EXPIRED" } });
  });

  it("refuses the code of an account deactivated between the two steps", async () => {
    const user = await createUser();
    const { challenge, code } = await startSignIn(app);
    await User.updateOne({ _id: user._id }, { status: "deactivated" });
    const res = await verifyCode(app, challenge, code).expect(401);
    expect(res.body).toMatchObject({ error: { code: "INVALID_CREDENTIALS" } });
    expect(await Session.countDocuments()).toBe(0);
  });

  it("ends an earlier challenge when a new one starts", async () => {
    await createUser();
    const first = await startSignIn(app);
    const second = await startSignIn(app);
    await verifyCode(app, first.challenge, first.code).expect(401);
    await verifyCode(app, second.challenge, second.code).expect(200);
  });
});

describe("GET /api/v1/auth/code", () => {
  it("returns the live challenge", async () => {
    await createUser();
    const { challenge } = await startSignIn(app);
    const res = await getCode(challenge).expect(200);
    const data = (res.body as { data: { challenge: Challenge } }).data
      .challenge;
    expect(data).toMatchObject({
      purpose: "sign_in",
      email: EMAIL,
      attemptsLeft: 5,
      resendsLeft: 3,
    });
    const sentAt = Date.parse(data.resendAvailableAt) - 60_000;
    expect(Date.parse(data.codeExpiresAt) - sentAt).toBe(10 * 60_000);
    expect(Math.abs(sentAt - Date.now())).toBeLessThan(5_000);
  });

  it("answers 404 without a live challenge", async () => {
    await getCode().expect(404);
    await getCode("made-up").expect(404);
  });
});

describe("POST /api/v1/auth/code/resend", () => {
  it("waits 60 s, then sends a new code and kills the old one", async () => {
    await createUser();
    const { challenge, code } = await startSignIn(app);

    const early = await resend(challenge).expect(429);
    expect(early.body).toMatchObject({ error: { code: "RATE_LIMITED" } });
    const retryAfter = Number(early.headers["retry-after"]);
    expect(retryAfter).toBeGreaterThan(55);
    expect(retryAfter).toBeLessThanOrEqual(60);

    await age(61);
    const res = await resend(challenge).expect(202);
    expect(
      (res.body as { data: { challenge: Challenge } }).data.challenge,
    ).toMatchObject({ resendsLeft: 2, attemptsLeft: 5 });
    const newCode = codeIn(lastMailTo(EMAIL));
    expect(sentMail()).toHaveLength(2);

    if (newCode !== code) {
      const old = await verifyCode(app, challenge, code).expect(401);
      expect(old.body).toMatchObject({ error: { code: "CODE_INVALID" } });
    }
    await verifyCode(app, challenge, newCode).expect(200);
  });

  it("allows 3 resends per challenge", async () => {
    await createUser();
    const { challenge } = await startSignIn(app);
    for (let i = 0; i < 3; i++) {
      await age(61);
      await resend(challenge).expect(202);
    }
    await age(61);
    await resend(challenge).expect(429);
    expect(sentMail()).toHaveLength(4);
  });

  it("keeps counting wrong codes across resends", async () => {
    await createUser();
    const { challenge, code } = await startSignIn(app);
    for (let i = 0; i < 3; i++) {
      await verifyCode(app, challenge, wrongFor(code)).expect(401);
    }
    await age(61);
    const res = await resend(challenge).expect(202);
    expect(
      (res.body as { data: { challenge: Challenge } }).data.challenge
        .attemptsLeft,
    ).toBe(2);
  });

  it("answers CODE_EXPIRED without a live challenge", async () => {
    const res = await resend().expect(401);
    expect(res.body).toMatchObject({ error: { code: "CODE_EXPIRED" } });
  });
});

describe("limits", () => {
  it("sends at most 5 Sign-in code emails an hour per email", async () => {
    await createUser();
    for (let i = 0; i < 5; i++) await startSignIn(app);
    const res = await request(app)
      .post("/api/v1/auth/login")
      .set("Origin", APP_ORIGIN)
      .set("X-Forwarded-For", "203.0.113.50")
      .send({ email: EMAIL, password: "Correct-horse-9" })
      .expect(429);
    expect(res.body).toMatchObject({ error: { code: "RATE_LIMITED" } });
    expect(sentMail()).toHaveLength(5);
  });

  it("allows 10 code checks per 15 minutes per IP", async () => {
    for (let i = 0; i < 10; i++) {
      await verifyCode(app, undefined, "123456").expect(401);
    }
    await verifyCode(app, undefined, "123456").expect(429);
  });
});
