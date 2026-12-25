// Signing in with Telegram (PRD §5). Telegram's signing keys are mocked: the
// test signs its own ID tokens with a key it publishes as the JWKS, so the
// real verification code runs.
import { exportJWK, generateKeyPair, SignJWT, type CryptoKey } from "jose";
import request from "supertest";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { createApp } from "../../src/app.js";
import { Session } from "../../src/modules/auth/session.model.js";
import { TELEGRAM } from "../../src/modules/auth/telegram.service.js";
import { User } from "../../src/modules/users/user.model.js";
import type { UserStatus } from "../../src/modules/users/user.types.js";
import { createUser, setCookies } from "../helpers/auth.js";
import { useTestDb } from "../helpers/db.js";
import { APP_ORIGIN } from "../setup.js";

useTestDb();
const app = createApp();

const KID = "test-key";
const TELEGRAM_ID = 987654321;
let privateKey: CryptoKey;

beforeAll(async () => {
  const pair = await generateKeyPair("RS256");
  privateKey = pair.privateKey;
  const jwk = { ...(await exportJWK(pair.publicKey)), kid: KID, alg: "RS256" };
  vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
    if ((input as string | URL).toString() !== TELEGRAM.jwksUrl)
      throw new Error("unexpected request");
    return Promise.resolve(Response.json({ keys: [jwk] }));
  });
});

const now = () => Math.floor(Date.now() / 1000);

function idToken(claims: Record<string, unknown> = {}, key = privateKey) {
  return new SignJWT({
    iss: TELEGRAM.issuer,
    aud: "123456",
    sub: "1234123412341234123",
    iat: now(),
    exp: now() + 3600,
    id: TELEGRAM_ID,
    name: "Ada",
    preferred_username: "ada_new",
    ...claims,
  })
    .setProtectedHeader({ alg: "RS256", kid: KID })
    .sign(key);
}

const post = (body: object, locale = "en") =>
  request(app)
    .post("/api/v1/auth/telegram")
    .set("Origin", APP_ORIGIN)
    .set("Accept-Language", locale)
    .send(body);

async function connectedUser(status: UserStatus = "active") {
  const user = await createUser({ status });
  user.telegramId = String(TELEGRAM_ID);
  await user.save();
  return user;
}

async function expectRefused(res: request.Response, code: string) {
  expect(res.status).toBe(401);
  expect((res.body as { error: { code: string } }).error.code).toBe(code);
  expect(setCookies(res).access_token).toBeUndefined();
  expect(await Session.countDocuments()).toBe(0);
}

describe("POST /auth/telegram", () => {
  it("signs a connected user in without a Sign-in code", async () => {
    const user = await connectedUser();
    const res = await post({ idToken: await idToken() }, "fa").expect(200);
    expect(
      (res.body as { data: { user: { id: string } } }).data.user,
    ).toMatchObject({ id: user.id, locale: "fa" });
    const cookies = setCookies(res);
    expect(cookies.access_token?.value).toBeTruthy();
    expect(cookies.refresh_token?.value).toBeTruthy();
    expect(cookies.csrf_token?.value).toBeTruthy();
    const saved = await User.findById(user._id).lean();
    expect(saved?.telegramUsername).toBe("ada_new");
    expect(saved?.lastLoginAt).toBeInstanceOf(Date);
  });

  it("answers with the app-code step when two-factor sign-in is on", async () => {
    const user = await connectedUser();
    user.twoFactor = {
      secret: "sealed",
      enabledAt: new Date(),
      lastStep: 0,
      recoveryCodes: [],
    };
    await user.save();
    const res = await post({ idToken: await idToken() }).expect(202);
    expect(
      (res.body as { data: { challenge: { purpose: string } } }).data.challenge
        .purpose,
    ).toBe("two_factor");
    expect(setCookies(res).access_token).toBeUndefined();
    expect(setCookies(res).code_challenge?.value).toBeTruthy();
    expect(await Session.countDocuments()).toBe(0);
  });

  it("reads the user id when Telegram sends it as a string", async () => {
    const user = await connectedUser();
    const res = await post({
      idToken: await idToken({ id: String(TELEGRAM_ID) }),
    });
    expect(res.status).toBe(200);
    expect((res.body as { data: { user: { id: string } } }).data.user.id).toBe(
      user.id,
    );
  });

  it("never creates an account for an unknown Telegram", async () => {
    await createUser();
    await expectRefused(
      await post({ idToken: await idToken() }),
      "TELEGRAM_NOT_LINKED",
    );
    expect(await User.countDocuments()).toBe(1);
  });

  it("refuses a deactivated account", async () => {
    await connectedUser("deactivated");
    await expectRefused(
      await post({ idToken: await idToken() }),
      "TELEGRAM_AUTH_FAILED",
    );
  });

  it.each([
    ["for another bot", { aud: "999" }],
    ["from another issuer", { iss: "https://evil.example" }],
    ["older than five minutes", { iat: now() - 400 }],
    ["expired", { exp: now() - 60 }],
    ["without a user id", { id: undefined }],
    ["with a user id that isn't a number", { id: "ada" }],
  ])("refuses a token %s", async (_label, claims) => {
    await connectedUser();
    await expectRefused(
      await post({ idToken: await idToken(claims) }),
      "TELEGRAM_AUTH_FAILED",
    );
  });

  it("refuses a token signed with another key, or no token at all", async () => {
    await connectedUser();
    const { privateKey: other } = await generateKeyPair("RS256");
    await expectRefused(
      await post({ idToken: await idToken({}, other) }),
      "TELEGRAM_AUTH_FAILED",
    );
    await expectRefused(
      await post({ idToken: "nonsense" }),
      "TELEGRAM_AUTH_FAILED",
    );
    await post({}).expect(422);
  });

  it("only answers our own site", async () => {
    await connectedUser();
    await request(app)
      .post("/api/v1/auth/telegram")
      .set("Origin", "https://evil.example")
      .send({ idToken: await idToken() })
      .expect(403);
  });
});
