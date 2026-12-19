import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import { Session } from "../../src/modules/auth/session.model.js";
import {
  cookieHeader,
  createUser,
  sessionIdOf,
  setCookies,
  signIn,
  type Jar,
} from "../helpers/auth.js";
import { useTestDb } from "../helpers/db.js";
import { APP_ORIGIN } from "../setup.js";

useTestDb();
const app = createApp();

/** Sends `jar.csrf_token` as the CSRF header unless `csrf` is null. */
function post(
  path: string,
  jar: Partial<Jar>,
  csrf: string | null | undefined = jar.csrf_token,
) {
  const req = request(app)
    .post(`/api/v1${path}`)
    .set("Origin", APP_ORIGIN)
    .set("Cookie", cookieHeader(jar));
  return csrf ? req.set("X-CSRF-Token", csrf) : req;
}

const me = (jar: Jar) =>
  request(app)
    .get("/api/v1/me")
    .set("Cookie", cookieHeader({ access_token: jar.access_token }));

function expectCookiesCleared(res: request.Response) {
  const cookies = setCookies(res);
  for (const name of ["access_token", "refresh_token", "csrf_token"]) {
    expect(cookies[name]?.value).toBe("");
  }
}

let laptop: Jar;
let phone: Jar;
beforeEach(async () => {
  await createUser();
  laptop = await signIn(app);
  phone = await signIn(app);
});

describe("POST /api/v1/auth/logout", () => {
  it("ends only this session and clears its cookies", async () => {
    const res = await post("/auth/logout", laptop);
    expect(res.status).toBe(204);
    expectCookiesCleared(res);

    expect(await Session.findById(sessionIdOf(laptop)).lean()).toMatchObject({
      revokedReason: "logout",
    });
    await me(laptop).expect(401);
    await me(phone).expect(200);
  });

  it("can't be refreshed back to life", async () => {
    await post("/auth/logout", laptop).expect(204);
    const res = await post("/auth/refresh", laptop, null);
    expect(res.body).toMatchObject({ error: { code: "SESSION_REVOKED" } });
  });

  it("requires the CSRF token", async () => {
    const res = await post("/auth/logout", laptop, null);
    expect(res.body).toMatchObject({ error: { code: "CSRF_FAILED" } });
    await me(laptop).expect(200);
  });

  it("requires a session", async () => {
    const res = await post("/auth/logout", {});
    expect(res.status).toBe(401);
  });
});
