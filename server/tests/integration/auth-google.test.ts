// Sign in with Google (PRD §5). Google's token endpoint and
// signing keys are mocked: the test signs its own ID tokens with a key it
// publishes as the JWKS, so the real verification code runs.
import { exportJWK, generateKeyPair, SignJWT, type CryptoKey } from "jose";
import request from "supertest";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { createApp } from "../../src/app.js";
import { CodeChallenge } from "../../src/modules/auth/code-challenge.model.js";
import { GOOGLE } from "../../src/modules/auth/google.client.js";
import { safeReturnTo } from "../../src/modules/auth/google.service.js";
import { Session } from "../../src/modules/auth/session.model.js";
import { User } from "../../src/modules/users/user.model.js";
import {
  cookieHeader,
  createUser,
  setCookies,
  signIn,
  type Jar,
} from "../helpers/auth.js";
import { useTestDb } from "../helpers/db.js";

useTestDb();
const app = createApp();

const CLIENT_ID = "test-client-id";
const FAILED = "/login?error=oauth_failed";
const KID = "test-key";

let privateKey: CryptoKey;
let jwks: { keys: unknown[] };

beforeAll(async () => {
  const pair = await generateKeyPair("RS256");
  privateKey = pair.privateKey;
  jwks = {
    keys: [
      {
        ...(await exportJWK(pair.publicKey)),
        kid: KID,
        alg: "RS256",
        use: "sig",
      },
    ],
  };
});

type Claims = Record<string, unknown>;

/** What the mocked token endpoint answers next. */
let tokenResponse: (form: URLSearchParams) => Promise<Response>;
let tokenRequests: URLSearchParams[] = [];

const realFetch = globalThis.fetch;
beforeAll(() => {
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.href
          : input.url;
    if (url === GOOGLE.jwksUrl) return Response.json(jwks);
    if (url === GOOGLE.tokenUrl) {
      const form = new URLSearchParams(init?.body as URLSearchParams);
      tokenRequests.push(form);
      return tokenResponse(form);
    }
    return realFetch(input, init);
  });
});
afterEach(() => {
  tokenRequests = [];
});

function idToken(claims: Claims, key = privateKey) {
  return new SignJWT(claims)
    .setProtectedHeader({ alg: "RS256", kid: KID })
    .setIssuer("https://accounts.google.com")
    .setAudience(typeof claims.aud === "string" ? claims.aud : CLIENT_ID)
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(key);
}

/** Step one: returns the state cookie and the URL Google was sent. */
async function start(returnTo?: string) {
  const res = await request(app)
    .get("/api/v1/auth/google")
    .query(returnTo === undefined ? {} : { returnTo })
    .expect(302);
  const location = new URL(res.headers.location as string);
  const cookie = setCookies(res).oauth_google;
  return { res, location, cookie };
}

const DEFAULT_IDENTITY = {
  sub: "google-123",
  email: "pat@example.com",
  email_verified: true,
  name: "Pat Google",
};

/**
 * The whole round trip: start, Google "approves" with these claims, then
 * the callback. `claims` are merged over a verified identity; the nonce is
 * the one the server sent unless the claims give their own.
 */
async function signInWithGoogle(
  claims: Claims = {},
  {
    returnTo,
    tamper,
  }: {
    returnTo?: string;
    tamper?: (q: Record<string, string>, c: Record<string, string>) => void;
  } = {},
) {
  const { location, cookie } = await start(returnTo);
  const nonce = location.searchParams.get("nonce")!;
  tokenResponse = async () =>
    Response.json({
      id_token: await idToken({ ...DEFAULT_IDENTITY, nonce, ...claims }),
    });
  const query: Record<string, string> = {
    code: "auth-code",
    state: location.searchParams.get("state")!,
    scope: "openid email profile",
  };
  const cookies: Record<string, string> = { oauth_google: cookie!.value };
  tamper?.(query, cookies);
  const res = await request(app)
    .get("/api/v1/auth/google/callback")
    .query(query)
    .set("Cookie", cookieHeader(cookies))
    .expect(302);
  return res;
}

function expectSignedIn(res: request.Response, to = "/") {
  expect(res.headers.location).toBe(to);
  const c = setCookies(res);
  expect(c.access_token?.value).toBeTruthy();
  expect(c.refresh_token?.value).toBeTruthy();
  expect(c.csrf_token?.value).toBeTruthy();
  expect(c.oauth_google?.attributes.expires).toMatch(/1970/);
}

function expectFailed(res: request.Response) {
  expect(res.headers.location).toBe(FAILED);
  const c = setCookies(res);
  expect(c.access_token).toBeUndefined();
  expect(c.refresh_token).toBeUndefined();
}

describe("GET /auth/google", () => {
  it("redirects to Google with state, nonce and a PKCE S256 challenge", async () => {
    const { res, location, cookie } = await start("/products");
    expect(location.origin + location.pathname).toBe(GOOGLE.authorizeUrl);
    const p = location.searchParams;
    expect(p.get("client_id")).toBe(CLIENT_ID);
    expect(p.get("redirect_uri")).toBe(
      "http://localhost:3000/api/v1/auth/google/callback",
    );
    expect(p.get("response_type")).toBe("code");
    expect(p.get("scope")).toBe("openid email profile");
    expect(p.get("code_challenge_method")).toBe("S256");
    expect(p.get("code_challenge")).toMatch(/^[\w-]{43}$/);
    expect(p.get("state")).toMatch(/^[\w-]{43}$/);
    expect(p.get("nonce")).toMatch(/^[\w-]{43}$/);
    expect(res.headers["cache-control"]).toBe("no-store");

    expect(cookie?.attributes).toMatchObject({
      httponly: true,
      samesite: "Lax",
      path: "/api/v1/auth/google",
      "max-age": "600",
    });
    // The verifier itself never leaves in the URL.
    expect(location.href).not.toContain(cookie!.value.split(".")[0]!);
  });

  it("sends the PKCE verifier and redirect URI to the token endpoint", async () => {
    await signInWithGoogle();
    const form = tokenRequests[0]!;
    expect(form.get("grant_type")).toBe("authorization_code");
    expect(form.get("code")).toBe("auth-code");
    expect(form.get("code_verifier")).toMatch(/^[\w-]{43}$/);
    expect(form.get("redirect_uri")).toBe(
      "http://localhost:3000/api/v1/auth/google/callback",
    );
    expect(form.get("client_secret")).toBe("test-client-secret");
  });
});

describe("account resolution", () => {
  it("creates a verified `user` for a new email, with no Sign-in code", async () => {
    const res = await signInWithGoogle({}, { returnTo: "/products?page=2" });
    expectSignedIn(res, "/products?page=2");

    const user = await User.findOne({ email: "pat@example.com" }).lean();
    expect(user).toMatchObject({
      name: "Pat Google",
      role: "user",
      status: "active",
      googleId: "google-123",
      passwordHash: null,
      storeId: null,
    });
    expect(user?.emailVerifiedAt).toBeInstanceOf(Date);
    expect(user?.lastLoginAt).toBeInstanceOf(Date);
    expect(await Session.countDocuments({ userId: user!._id })).toBe(1);
    expect(await CodeChallenge.countDocuments()).toBe(0);
  });

  it("signs in an account already linked by googleId, even if Google's email changed", async () => {
    const existing = await createUser({ email: "old@example.com" });
    existing.googleId = "google-123";
    await existing.save();

    const res = await signInWithGoogle({ email: "renamed@example.com" });
    expectSignedIn(res);
    expect(await User.countDocuments()).toBe(1);
    const user = await User.findById(existing._id).lean();
    expect(user?.email).toBe("old@example.com");
    expect(user?.lastLoginAt).toBeInstanceOf(Date);
    expect(await Session.countDocuments({ userId: existing._id })).toBe(1);
  });

  it("ends on the app-code step when two-factor sign-in is on", async () => {
    const existing = await createUser({ email: "pat@example.com" });
    existing.googleId = "google-123";
    existing.twoFactor = {
      secret: "sealed",
      enabledAt: new Date(),
      lastStep: 0,
      recoveryCodes: [],
    };
    await existing.save();

    const res = await signInWithGoogle({}, { returnTo: "/cart" });
    expect(res.headers.location).toBe("/sign-in-code?returnTo=%2Fcart");
    const c = setCookies(res);
    expect(c.access_token).toBeUndefined();
    expect(c.code_challenge?.value).toBeTruthy();
    expect(await Session.countDocuments()).toBe(0);
    expect(await CodeChallenge.findOne().lean()).toMatchObject({
      purpose: "two_factor",
      method: "google",
    });
  });

  it("links an existing account by email instead of creating a duplicate", async () => {
    const existing = await createUser({
      email: "pat@example.com",
      role: "admin",
    });

    const res = await signInWithGoogle({ email: "Pat@Example.com" });
    expectSignedIn(res);
    expect(await User.countDocuments()).toBe(1);
    const user = await User.findById(existing._id).lean();
    expect(user).toMatchObject({
      googleId: "google-123",
      role: "admin",
      status: "active",
    });
    expect(user?.passwordHash).toBeTruthy();
    expect(user?.emailVerifiedAt).toBeInstanceOf(Date);
  });

  it.each([
    ["deactivated by googleId", "google-123"],
    ["deactivated by email", null],
  ])("rejects an account %s", async (_label, googleId) => {
    const user = await createUser({
      email: "pat@example.com",
      status: "deactivated",
    });
    user.googleId = googleId;
    await user.save();

    expectFailed(await signInWithGoogle());
    expect(await Session.countDocuments()).toBe(0);
    expect((await User.findById(user._id).lean())?.status).toBe("deactivated");
  });

  it("won't relink an account already linked to another Google account", async () => {
    const user = await createUser({ email: "pat@example.com" });
    user.googleId = "google-other";
    await user.save();

    expectFailed(await signInWithGoogle());
    expect((await User.findById(user._id).lean())?.googleId).toBe(
      "google-other",
    );
    expect(await User.countDocuments()).toBe(1);
  });
});

describe("rejected callbacks", () => {
  it("requires email_verified", async () => {
    expectFailed(await signInWithGoogle({ email_verified: false }));
    expect(await User.countDocuments()).toBe(0);
  });

  it("rejects a state that doesn't match the cookie", async () => {
    const res = await signInWithGoogle(
      {},
      { tamper: (q) => (q.state = "x".repeat(43)) },
    );
    expectFailed(res);
    // The code is never exchanged.
    expect(tokenRequests).toHaveLength(0);
  });

  it("rejects a callback without the oauth cookie", async () => {
    const res = await signInWithGoogle(
      {},
      { tamper: (_q, c) => delete c.oauth_google },
    );
    expectFailed(res);
    expect(tokenRequests).toHaveLength(0);
  });

  it("rejects a tampered oauth cookie", async () => {
    const res = await signInWithGoogle(
      {},
      {
        tamper: (_q, c) => {
          const [payload, sig] = c.oauth_google!.split(".");
          const state = JSON.parse(
            Buffer.from(payload!, "base64url").toString(),
          ) as Claims;
          state.returnTo = "/elsewhere";
          c.oauth_google = `${Buffer.from(JSON.stringify(state)).toString("base64url")}.${sig}`;
        },
      },
    );
    expectFailed(res);
  });

  it("rejects an ID token with the wrong nonce", async () => {
    expectFailed(await signInWithGoogle({ nonce: "not-the-nonce" }));
  });

  it("rejects an ID token for another audience", async () => {
    expectFailed(await signInWithGoogle({ aud: "someone-else" }));
  });

  it("rejects an ID token signed with an unknown key", async () => {
    const other = await generateKeyPair("RS256");
    const { location, cookie } = await start();
    const nonce = location.searchParams.get("nonce")!;
    tokenResponse = async () =>
      Response.json({
        id_token: await idToken(
          { ...DEFAULT_IDENTITY, nonce },
          other.privateKey,
        ),
      });
    const res = await request(app)
      .get("/api/v1/auth/google/callback")
      .query({ code: "c", state: location.searchParams.get("state")! })
      .set("Cookie", cookieHeader({ oauth_google: cookie!.value }))
      .expect(302);
    expectFailed(res);
  });

  it("fails cleanly when the token endpoint refuses the code", async () => {
    const { location, cookie } = await start();
    tokenResponse = () =>
      Promise.resolve(
        Response.json({ error: "invalid_grant" }, { status: 400 }),
      );
    const res = await request(app)
      .get("/api/v1/auth/google/callback")
      .query({ code: "c", state: location.searchParams.get("state")! })
      .set("Cookie", cookieHeader({ oauth_google: cookie!.value }))
      .expect(302);
    expectFailed(res);
  });

  it("passes on Google's own error (consent denied)", async () => {
    const res = await signInWithGoogle(
      {},
      {
        tamper: (q) => {
          delete q.code;
          q.error = "access_denied";
        },
      },
    );
    expectFailed(res);
    expect(tokenRequests).toHaveLength(0);
  });
});

describe("returnTo", () => {
  it.each([
    ["/products", "/products"],
    ["/products?q=a#x", "/products?q=a#x"],
    [undefined, "/"],
    ["", "/"],
    ["products", "/"],
    ["//evil.example", "/"],
    ["/\\evil.example", "/"],
    ["https://evil.example/", "/"],
    ["/ok\nSet-Cookie:x", "/"],
    [["/a", "/b"], "/"],
  ])("%j → %s", (input, expected) => {
    expect(safeReturnTo(input)).toBe(expected);
  });

  it("falls back to the storefront for an off-site returnTo", async () => {
    expectSignedIn(
      await signInWithGoogle({}, { returnTo: "//evil.example" }),
      "/",
    );
  });
});

describe("rate limit", () => {
  it("redirects to the login error instead of answering JSON", async () => {
    for (let i = 0; i < 20; i += 1) {
      await request(app).get("/api/v1/auth/google").expect(302);
    }
    const res = await request(app).get("/api/v1/auth/google").expect(302);
    expect(res.headers.location).toBe(FAILED);
  });
});

describe("locale", () => {
  const googleIn = async (locale: string, returnTo?: string) => {
    const res = await request(app)
      .get("/api/v1/auth/google")
      .query({ locale, ...(returnTo ? { returnTo } : {}) })
      .expect(302);
    const location = new URL(res.headers.location as string);
    tokenResponse = async () =>
      Response.json({
        id_token: await idToken({
          ...DEFAULT_IDENTITY,
          nonce: location.searchParams.get("nonce")!,
        }),
      });
    return (query: Record<string, string>) =>
      request(app)
        .get("/api/v1/auth/google/callback")
        .query({ state: location.searchParams.get("state")!, ...query })
        .set(
          "Cookie",
          cookieHeader({ oauth_google: setCookies(res).oauth_google!.value }),
        )
        .expect(302);
  };

  it("comes back in the page's language and saves it on the user", async () => {
    const callback = await googleIn("fa", "/cart");
    expectSignedIn(await callback({ code: "c" }), "/fa/cart");
    expect((await User.findOne().lean())?.locale).toBe("fa");
  });

  it("lands on the home page of that language without a returnTo", async () => {
    expectSignedIn(await (await googleIn("ckb"))({ code: "c" }), "/ckb");
  });

  it("keeps the language and returnTo when the person cancels", async () => {
    const callback = await googleIn("ar", "/cart?x=1");
    const res = await callback({ error: "access_denied" });
    expect(res.headers.location).toBe(
      "/ar/login?error=oauth_failed&returnTo=%2Fcart%3Fx%3D1",
    );
    expect(setCookies(res).access_token).toBeUndefined();
  });

  it("ignores a locale we don't have", async () => {
    expectSignedIn(await (await googleIn("//evil"))({ code: "c" }), "/");
  });
});

describe("GET /auth/google/link (connect from Profile)", () => {
  async function link(jar: Jar, claims: Claims = {}) {
    const startRes = await request(app)
      .get("/api/v1/auth/google/link")
      .query({ locale: "fa" })
      .set("Cookie", cookieHeader(jar))
      .expect(302);
    const location = new URL(startRes.headers.location as string);
    const nonce = location.searchParams.get("nonce")!;
    tokenResponse = async () =>
      Response.json({
        id_token: await idToken({ ...DEFAULT_IDENTITY, nonce, ...claims }),
      });
    return request(app)
      .get("/api/v1/auth/google/callback")
      .query({ code: "auth-code", state: location.searchParams.get("state")! })
      .set(
        "Cookie",
        cookieHeader({
          oauth_google: setCookies(startRes).oauth_google!.value,
        }),
      )
      .expect(302);
  }

  it("links the Google account to the signed-in one, without a new session", async () => {
    const user = await createUser();
    const jar = await signIn(app);
    const res = await link(jar);
    expect(res.headers.location).toBe("/fa/account/profile?google=connected");
    expect(setCookies(res).access_token).toBeUndefined();
    expect((await User.findById(user._id))?.googleId).toBe("google-123");
  });

  it("refuses a Google account linked to someone else", async () => {
    await createUser({ email: "other@example.com" }).then((u) =>
      User.updateOne({ _id: u._id }, { googleId: "google-123" }),
    );
    const user = await createUser();
    const res = await link(await signIn(app));
    expect(res.headers.location).toBe("/fa/account/profile?google=failed");
    expect((await User.findById(user._id))?.googleId).toBeNull();
  });

  it("needs a session", async () => {
    const res = await request(app).get("/api/v1/auth/google/link").expect(302);
    expect(res.headers.location).toBe(FAILED);
  });
});
