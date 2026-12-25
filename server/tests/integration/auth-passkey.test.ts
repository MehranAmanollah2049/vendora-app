// Passkeys (PRD §5): added in Profile, then they sign in alone and pass the
// check before sensitive actions. A software passkey stands in for the
// browser and the device (tests/helpers/passkey.ts).
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import { settleAfterResponse } from "../../src/lib/after-response.js";
import { Passkey } from "../../src/modules/auth/passkey.model.js";
import { Session } from "../../src/modules/auth/session.model.js";
import { Notification } from "../../src/modules/notifications/notification.model.js";
import {
  cookieHeader,
  createUser,
  sessionIdOf,
  setCookies,
  signIn,
  type Jar,
} from "../helpers/auth.js";
import { useTestDb } from "../helpers/db.js";
import { codeIn, lastMailTo } from "../helpers/mail.js";
import { softPasskey } from "../helpers/passkey.js";
import { APP_ORIGIN } from "../setup.js";

useTestDb();
const app = createApp();
const CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";

type Res = { body: unknown };
const dataOf = <T>(res: Res) => (res.body as { data: T }).data;
const errorOf = (res: Res) =>
  (res.body as { error: { code: string; details: Record<string, unknown> } })
    .error;

function call(
  jar: Partial<Jar>,
  method: "get" | "post" | "patch" | "delete",
  path: string,
) {
  const req = request(app)
    [method](`/api/v1${path}`)
    .set("Origin", APP_ORIGIN)
    .set("User-Agent", CHROME)
    .set("Cookie", cookieHeader(jar));
  return jar.csrf_token ? req.set("X-CSRF-Token", jar.csrf_token) : req;
}
const challengeOf = (res: Res) =>
  dataOf<{ options: { challenge: string } }>(res).options.challenge;

/** Adds a passkey from Profile. */
async function addPasskey(jar: Jar, key = softPasskey()) {
  const options = await call(jar, "post", "/me/passkeys/options").expect(200);
  const res = await call(jar, "post", "/me/passkeys")
    .send({ response: key.create(challengeOf(options)) })
    .expect(201);
  return { key, passkey: dataOf<{ id: string; name: string }>(res) };
}

function passkeySignIn(response: object) {
  return request(app)
    .post("/api/v1/auth/passkey")
    .set("Origin", APP_ORIGIN)
    .send({ response });
}
async function signInOptions() {
  return challengeOf(
    await request(app)
      .post("/api/v1/auth/passkey/options")
      .set("Origin", APP_ORIGIN)
      .expect(200),
  );
}

/** Passes the check with `key`: adding a passkey clears earlier checks. */
async function checkWith(key: ReturnType<typeof softPasskey>) {
  const options = await call(jar, "post", "/me/verify/passkey/options").expect(
    200,
  );
  await call(jar, "post", "/me/verify/passkey")
    .send({ response: key.get(challengeOf(options)) })
    .expect(200);
}

let jar: Jar;
beforeEach(async () => {
  await createUser();
  jar = await signIn(app);
});

describe("adding passkeys", () => {
  it("adds one named after the device, lists, renames and removes it", async () => {
    const { passkey, key } = await addPasskey(jar);
    expect(passkey.name).toBe("Chrome on Windows");
    const list = await call(jar, "get", "/me/passkeys").expect(200);
    expect(dataOf<object[]>(list)).toEqual([
      expect.objectContaining({ id: passkey.id, lastUsedAt: null }),
    ]);

    // Adding it cleared the sign-in's check (owner, 2026-12-25): the new
    // passkey passes the next one.
    await call(jar, "patch", `/me/passkeys/${passkey.id}`)
      .send({ name: "Work laptop" })
      .expect(403);
    await checkWith(key);
    await call(jar, "patch", `/me/passkeys/${passkey.id}`)
      .send({ name: "Work laptop" })
      .expect(200);
    await call(jar, "delete", `/me/passkeys/${passkey.id}`).expect(204);
    await call(jar, "delete", `/me/passkeys/${passkey.id}`).expect(404);
    await settleAfterResponse();
    expect(
      (await Notification.find({ category: "security" }).lean())
        .filter((n) => n.type.startsWith("passkey."))
        .map((n) => [n.type, n.params.name]),
    ).toEqual([
      ["passkey.added", "Chrome on Windows"],
      ["passkey.removed", "Work laptop"],
    ]);
  });

  it("refuses a challenge it didn't hand out, and the same passkey twice", async () => {
    const key = softPasskey();
    const forged = await call(jar, "post", "/me/passkeys")
      .send({ response: key.create("bm90LW91cnM") })
      .expect(400);
    expect(errorOf(forged).code).toBe("PASSKEY_FAILED");
    await addPasskey(jar, key);
    await checkWith(key);
    const options = await call(jar, "post", "/me/passkeys/options").expect(200);
    await call(jar, "post", "/me/passkeys")
      .send({ response: key.create(challengeOf(options)) })
      .expect(409);
  });

  it("keeps other people's passkeys out of reach", async () => {
    const { passkey } = await addPasskey(jar);
    await createUser({ email: "other@example.com" });
    const other = await signIn(app, "other@example.com");
    await call(other, "patch", `/me/passkeys/${passkey.id}`)
      .send({ name: "Mine" })
      .expect(404);
    await call(other, "delete", `/me/passkeys/${passkey.id}`).expect(404);
    await call(other, "delete", "/me/passkeys/not-an-id").expect(404);
  });
});

describe("signing in with a passkey", () => {
  it("signs in with it alone, as a checked Session; a used answer fails", async () => {
    const { key } = await addPasskey(jar);
    const response = key.get(await signInOptions());
    const res = await passkeySignIn(response).expect(200);
    expect(dataOf<{ user: { email: string } }>(res).user.email).toBe(
      "person@example.com",
    );
    const c = setCookies(res);
    const session = await Session.findById(
      sessionIdOf({
        access_token: c.access_token!.value,
        refresh_token: c.refresh_token!.value,
        csrf_token: c.csrf_token!.value,
      }),
    );
    expect(session?.verifiedAt).toBeInstanceOf(Date);
    expect((await Passkey.findOne().lean())?.lastUsedAt).toBeInstanceOf(Date);

    // Replayed: its challenge is spent.
    expect(errorOf(await passkeySignIn(response).expect(401)).code).toBe(
      "PASSKEY_FAILED",
    );
  });

  it("fails for another site's answer or an unknown passkey", async () => {
    const { key } = await addPasskey(jar);
    await passkeySignIn(
      key.get(await signInOptions(), { at: "https://evil.example" }),
    ).expect(401);
    await passkeySignIn(softPasskey().get(await signInOptions())).expect(401);
  });
});

describe("the check with a passkey", () => {
  const age = () =>
    Session.updateMany(
      {},
      { $set: { verifiedAt: new Date(Date.now() - 11 * 60_000) } },
    );

  it("asks a passkey-only account, which passes with the passkey", async () => {
    const { key } = await addPasskey(jar);
    await age();
    const asked = await call(jar, "patch", "/me")
      .send({ name: "Bo" })
      .expect(403);
    expect(errorOf(asked).details).toEqual({ methods: ["passkey", "email"] });

    const options = await call(
      jar,
      "post",
      "/me/verify/passkey/options",
    ).expect(200);
    await call(jar, "post", "/me/verify/passkey")
      .send({ response: key.get(challengeOf(options)) })
      .expect(200);
    await call(jar, "patch", "/me").send({ name: "Bo" }).expect(200);
  });

  it("or with an emailed code, so a lost device can't lock it out", async () => {
    await addPasskey(jar);
    await age();
    await call(jar, "post", "/me/verify/email").expect(202);
    const code = codeIn(lastMailTo("person@example.com"));
    await call(jar, "post", "/me/verify").send({ code }).expect(200);
    await call(jar, "post", "/me/verify").send({ code }).expect(422);
    await call(jar, "patch", "/me").send({ name: "Bo" }).expect(200);
  });
});
