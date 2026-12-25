// Profile & security (PRD §12.6): profile fields, photo upload, password,
// email change, sessions and connected accounts.
import { exportJWK, generateKeyPair, SignJWT, type CryptoKey } from "jose";
import sharp from "sharp";
import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { createApp } from "../../src/app.js";
import { settleAfterResponse } from "../../src/lib/after-response.js";
import { realtime } from "../../src/lib/drivers/realtime.js";
import { Session } from "../../src/modules/auth/session.model.js";
import { TELEGRAM } from "../../src/modules/auth/telegram.service.js";
import { Notification } from "../../src/modules/notifications/notification.model.js";
import { User } from "../../src/modules/users/user.model.js";
import {
  cookieHeader,
  createUser,
  PASSWORD,
  sessionIdOf,
  signIn,
  type Jar,
} from "../helpers/auth.js";
import { useTestDb } from "../helpers/db.js";
import { clearOutbox, lastMailTo, sentMail } from "../helpers/mail.js";
import { APP_ORIGIN } from "../setup.js";

useTestDb();
const app = createApp();

type Res = { body: unknown };
const dataOf = <T>(res: Res) => (res.body as { data: T }).data;
const errorOf = (res: Res) =>
  (
    res.body as {
      error: { code: string; details: { fields: Record<string, string> } };
    }
  ).error;

type Method = "get" | "post" | "patch" | "delete";

/** A signed-in call with the CSRF token. */
function call(jar: Partial<Jar>, method: Method, path: string) {
  const req = request(app)
    [method](`/api/v1${path}`)
    .set("Origin", APP_ORIGIN)
    .set("Cookie", cookieHeader(jar));
  return jar.csrf_token ? req.set("X-CSRF-Token", jar.csrf_token) : req;
}

const securityTypes = async () =>
  (await Notification.find({ category: "security" }).lean())
    .map((n) => n.type)
    .filter((t) => t !== "session.created");

let jar: Jar;
beforeEach(async () => {
  await createUser();
  jar = await signIn(app);
  clearOutbox();
});

describe("PATCH /me (profile)", () => {
  it("saves the name and a photo this server stored, and removes it", async () => {
    const url = "/api/v1/uploads/0f8fad5b-d9cb-469f-a165-70867728950e.webp";
    const res = await call(jar, "patch", "/me")
      .send({ name: "  Ada Lovelace ", avatarUrl: url })
      .expect(200);
    expect(dataOf<{ user: object }>(res).user).toMatchObject({
      name: "Ada Lovelace",
      avatarUrl: url,
    });
    await call(jar, "patch", "/me").send({ avatarUrl: null }).expect(200);
    expect((await User.findOne())?.avatarUrl).toBeNull();
  });

  it("refuses a photo from anywhere else and a too-short name", async () => {
    for (const body of [
      { avatarUrl: "https://evil.example/a.webp" },
      { avatarUrl: "/api/v1/uploads/../x.webp" },
      { name: "A" },
    ]) {
      await call(jar, "patch", "/me").send(body).expect(422);
    }
  });
});

describe("POST /uploads/images", () => {
  it("re-encodes an image to a square WebP and answers its URL", async () => {
    const png = await sharp({
      create: { width: 900, height: 600, channels: 3, background: "#d61f3a" },
    })
      .png()
      .toBuffer();
    const res = await call(jar, "post", "/uploads/images?kind=avatar")
      .attach("file", png, "me.png")
      .expect(201);
    const url = dataOf<{ url: string }>(res).url;
    expect(url).toMatch(/^\/api\/v1\/uploads\/[0-9a-f-]{36}\.webp$/);
    const served = await request(app).get(url).buffer(true).expect(200);
    const meta = await sharp(served.body as Buffer).metadata();
    expect(meta).toMatchObject({ format: "webp", width: 512, height: 512 });
  });

  it("refuses a file that isn't an image, an unknown kind and guests", async () => {
    await call(jar, "post", "/uploads/images?kind=avatar")
      .attach("file", Buffer.from("<svg></svg>"), "x.png")
      .expect(415);
    await call(jar, "post", "/uploads/images?kind=poster")
      .attach("file", Buffer.from("x"), "x.png")
      .expect(422);
    // Banners are the admins' (10N).
    await call(jar, "post", "/uploads/images?kind=banner")
      .attach("file", Buffer.from("x"), "x.png")
      .expect(403);
    await call({}, "post", "/uploads/images?kind=avatar")
      .attach("file", Buffer.from("x"), "x.png")
      .expect(401);
  });
});

describe("PATCH /me/password", () => {
  const change = (j: Jar, currentPassword: string, newPassword: string) =>
    call(j, "patch", "/me/password").send({ currentPassword, newPassword });

  it("changes it, keeps this device and signs out the others", async () => {
    const other = await signIn(app);
    await change(jar, PASSWORD, "blue-lantern-42").expect(204);
    await call(jar, "get", "/me").expect(200);
    await call(other, "get", "/me").expect(401);
    expect((await Session.findById(sessionIdOf(other)))?.revokedReason).toBe(
      "password_changed",
    );
    await settleAfterResponse();
    expect(await securityTypes()).toEqual(["password.changed"]);
  });

  it("refuses a wrong current password, a weak one and the same one", async () => {
    const wrong = await change(jar, "nope-nope-1", "blue-lantern-42");
    expect(wrong.status).toBe(422);
    expect(errorOf(wrong).details.fields).toHaveProperty("currentPassword");
    for (const next of ["short1", PASSWORD]) {
      const res = await change(jar, PASSWORD, next).expect(422);
      expect(errorOf(res).details.fields).toHaveProperty("newPassword");
    }
  });

  it("answers NO_PASSWORD for an account made with Google", async () => {
    await User.updateOne({}, { passwordHash: null });
    const res = await change(jar, "anything", "blue-lantern-42").expect(409);
    expect(errorOf(res).code).toBe("NO_PASSWORD");
  });
});

describe("email change", () => {
  const ask = (newEmail: string, locale = "en") =>
    call(jar, "post", "/me/email")
      .set("Accept-Language", locale)
      .send({ newEmail });
  const tokenIn = (text: string) =>
    /\/confirm-email\?token=([\w-]{43})\b/.exec(text)![1]!;
  const confirm = (token: string) =>
    request(app)
      .post("/api/v1/auth/verify-email")
      .set("Origin", APP_ORIGIN)
      .send({ token });

  it("emails a link to the new address; opening it changes the email", async () => {
    const res = await ask("New@Example.com", "fa").expect(202);
    expect(
      dataOf<{ emailChange: { email: string } }>(res).emailChange.email,
    ).toBe("new@example.com");
    const mail = lastMailTo("new@example.com");
    expect(mail.text).toContain("/fa/confirm-email?token=");
    const security = await call(jar, "get", "/me/security").expect(200);
    expect(
      dataOf<{ emailChange: { email: string } }>(security).emailChange.email,
    ).toBe("new@example.com");

    const done = await confirm(tokenIn(mail.text)).expect(200);
    expect(dataOf(done)).toEqual({ email: "new@example.com" });
    expect((await User.findOne())?.email).toBe("new@example.com");
    await settleAfterResponse();
    expect(lastMailTo("person@example.com").text).toContain("new@example.com");
    expect(await securityTypes()).toEqual(["email.changed"]);
    // Once only.
    await confirm(tokenIn(mail.text)).expect(404);
  });

  it("kills the older link when a newer change is asked", async () => {
    await ask("first@example.com").expect(202);
    const first = tokenIn(lastMailTo("first@example.com").text);
    await ask("second@example.com").expect(202);
    await confirm(first).expect(404);
    expect((await User.findOne())?.email).toBe("person@example.com");
  });

  it("refuses the same address and a taken one", async () => {
    await ask("person@example.com").expect(422);
    await createUser({ email: "taken@example.com" });
    const res = await ask("taken@example.com").expect(409);
    expect(errorOf(res).code).toBe("EMAIL_TAKEN");
    expect(sentMail()).toHaveLength(0);
  });

  it("answers EMAIL_TAKEN when the address was taken before the link was opened", async () => {
    await ask("late@example.com").expect(202);
    await createUser({ email: "late@example.com" });
    const res = await confirm(tokenIn(lastMailTo("late@example.com").text));
    expect(res.status).toBe(409);
  });
});

describe("sessions", () => {
  it("lists them, ends one, then every other one", async () => {
    const second = await signIn(app);
    const third = await signIn(app);
    const list = await call(jar, "get", "/me/sessions").expect(200);
    expect(dataOf(list)).toHaveLength(3);
    expect(
      dataOf<{ id: string; current: boolean }[]>(list).find((s) => s.current)
        ?.id,
    ).toBe(sessionIdOf(jar));

    const publish = vi.spyOn(realtime(), "publish");
    await call(jar, "delete", `/me/sessions/${sessionIdOf(second)}`).expect(
      204,
    );
    await settleAfterResponse();
    // The ended device hears it and rechecks `/me` at once.
    expect(publish).toHaveBeenCalledWith(
      expect.stringMatching(/^private-user-/),
      "me.updated",
      {},
    );
    publish.mockRestore();
    await call(second, "get", "/me").expect(401);
    await call(jar, "post", "/auth/logout-all").expect(204);
    await call(third, "get", "/me").expect(401);
    await call(jar, "get", "/me").expect(200);
  });

  it("answers 404 for someone else's session", async () => {
    await createUser({ email: "other@example.com" });
    const other = await signIn(app, "other@example.com");
    await call(jar, "delete", `/me/sessions/${sessionIdOf(other)}`).expect(404);
    await call(jar, "delete", "/me/sessions/not-an-id").expect(404);
    await call(other, "get", "/me").expect(200);
  });
});

describe("connected accounts", () => {
  let privateKey: CryptoKey;
  beforeAll(async () => {
    const pair = await generateKeyPair("RS256");
    privateKey = pair.privateKey;
    const jwk = {
      ...(await exportJWK(pair.publicKey)),
      kid: "k",
      alg: "RS256",
    };
    const realFetch = globalThis.fetch;
    vi.spyOn(globalThis, "fetch").mockImplementation((input, init) =>
      input === TELEGRAM.jwksUrl
        ? Promise.resolve(Response.json({ keys: [jwk] }))
        : realFetch(input, init),
    );
  });
  const idToken = () =>
    new SignJWT({ id: 4242, preferred_username: "ada" })
      .setProtectedHeader({ alg: "RS256", kid: "k" })
      .setIssuer(TELEGRAM.issuer)
      .setAudience("123456")
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(privateKey);

  it("connects and disconnects Telegram, telling the person each time", async () => {
    await call(jar, "post", "/me/telegram")
      .send({ idToken: await idToken() })
      .expect(204);
    const res = await call(jar, "get", "/me/security").expect(200);
    expect(dataOf(res)).toEqual({
      hasPassword: true,
      emailChange: null,
      google: false,
      telegram: { username: "ada" },
      twoFactor: null,
      verification: {
        methods: [],
        verifiedUntil: expect.any(String) as string,
      },
    });
    await call(jar, "delete", "/me/telegram").expect(204);
    // Nothing connected: nothing to tell.
    await call(jar, "delete", "/me/google").expect(204);
    await settleAfterResponse();
    expect(await securityTypes()).toEqual([
      "account.connected",
      "account.disconnected",
    ]);
  });

  it("refuses a Telegram account connected to someone else", async () => {
    await createUser({ email: "other@example.com" }).then((u) =>
      User.updateOne({ _id: u._id }, { telegramId: "4242" }),
    );
    const res = await call(jar, "post", "/me/telegram")
      .send({ idToken: await idToken() })
      .expect(409);
    expect(errorOf(res).code).toBe("TELEGRAM_ALREADY_LINKED");
  });
});
