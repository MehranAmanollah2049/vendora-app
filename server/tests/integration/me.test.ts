import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import { User } from "../../src/modules/users/user.model.js";
import { cookieHeader, createUser, signIn, type Jar } from "../helpers/auth.js";
import { useTestDb } from "../helpers/db.js";
import { APP_ORIGIN } from "../setup.js";

useTestDb();
const app = createApp();

function patchMe(
  jar: Partial<Jar>,
  body: object,
  csrf: string | undefined = jar.csrf_token,
) {
  const req = request(app)
    .patch("/api/v1/me")
    .set("Origin", APP_ORIGIN)
    .set("Cookie", cookieHeader(jar));
  return (csrf ? req.set("X-CSRF-Token", csrf) : req).send(body);
}

const savedLocale = async () =>
  (await User.findOne({ email: "person@example.com" }).lean())?.locale;

let jar: Jar;
beforeEach(async () => {
  await createUser();
  jar = await signIn(app);
});

describe("PATCH /api/v1/me", () => {
  it("saves the language and answers with the user", async () => {
    const res = await patchMe(jar, { locale: "ckb" });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      data: { user: { email: "person@example.com", locale: "ckb" } },
    });
    expect(await savedLocale()).toBe("ckb");
  });

  it("refuses an unknown language, an empty body and other fields", async () => {
    for (const body of [
      { locale: "de" },
      {},
      { locale: "fa", role: "admin" },
    ]) {
      const res = await patchMe(jar, body);
      expect(res.status).toBe(422);
    }
    expect(await savedLocale()).toBe("en");
  });

  it("requires a session and the CSRF token", async () => {
    await patchMe({}, { locale: "fa" }).expect(401);
    const { access_token } = jar;
    await patchMe({ access_token }, { locale: "fa" }).expect(403);
    expect(await savedLocale()).toBe("en");
  });
});
