import request, { type Response } from "supertest";

import { hashPassword } from "../../src/lib/password.js";
import { User } from "../../src/modules/users/user.model.js";
import type { Role, UserStatus } from "../../src/modules/users/user.types.js";
import { APP_ORIGIN } from "../setup.js";
import { codeIn, lastMailTo, takeMailTo } from "./mail.js";

export const PASSWORD = "Correct-horse-9";

let passwordHash: string | undefined;

export async function createUser(
  fields: {
    email?: string;
    role?: Role;
    status?: UserStatus;
    passwordHash?: string | null;
  } = {},
) {
  passwordHash ??= await hashPassword(PASSWORD);
  return User.create({
    name: "Test Person",
    email: fields.email ?? "person@example.com",
    role: fields.role ?? "user",
    status: fields.status ?? "active",
    passwordHash:
      fields.passwordHash === undefined ? passwordHash : fields.passwordHash,
  });
}

export type ParsedCookie = {
  name: string;
  value: string;
  attributes: Record<string, string | true>;
};

/** Parses the Set-Cookie headers of a response, by cookie name. */
export function setCookies(res: Response): Record<string, ParsedCookie> {
  const raw = res.headers["set-cookie"] as unknown as string[] | undefined;
  const cookies: Record<string, ParsedCookie> = {};
  for (const header of raw ?? []) {
    const [pair = "", ...parts] = header.split(";").map((p) => p.trim());
    const eq = pair.indexOf("=");
    const name = pair.slice(0, eq);
    const attributes: Record<string, string | true> = {};
    for (const part of parts) {
      const i = part.indexOf("=");
      if (i === -1) attributes[part.toLowerCase()] = true;
      else attributes[part.slice(0, i).toLowerCase()] = part.slice(i + 1);
    }
    cookies[name] = {
      name,
      value: decodeURIComponent(pair.slice(eq + 1)),
      attributes,
    };
  }
  return cookies;
}

/** A `Cookie` request header carrying the given cookies. */
export function cookieHeader(cookies: Record<string, string>): string {
  return Object.entries(cookies)
    .map(([name, value]) => `${name}=${encodeURIComponent(value)}`)
    .join("; ");
}

export type Jar = {
  access_token: string;
  refresh_token: string;
  csrf_token: string;
};

/** Step one of a password sign-in: the password. Answers 202 with the
 * `code_challenge` cookie; returns it with the code emailed for it. */
export async function startSignIn(
  app: Parameters<typeof request>[0],
  email = "person@example.com",
  password = PASSWORD,
  { take = false } = {},
): Promise<{ challenge: string; code: string; res: Response }> {
  const res = await request(app)
    .post("/api/v1/auth/login")
    .set("Origin", APP_ORIGIN)
    .send({ email, password })
    .expect(202);
  return {
    challenge: setCookies(res).code_challenge!.value,
    code: codeIn(take ? takeMailTo(email) : lastMailTo(email)),
    res,
  };
}

/** Step two: sends a code for the challenge cookie. */
export function verifyCode(
  app: Parameters<typeof request>[0],
  challenge: string | undefined,
  code: string,
) {
  const req = request(app)
    .post("/api/v1/auth/code/verify")
    .set("Origin", APP_ORIGIN);
  if (challenge) req.set("Cookie", cookieHeader({ code_challenge: challenge }));
  return req.send({ code });
}

/** Signs in through the real two-step flow (password, then the Sign-in code
 * read from the console mail driver) and returns the session cookies. */
export async function signIn(
  app: Parameters<typeof request>[0],
  email = "person@example.com",
  password = PASSWORD,
): Promise<Jar> {
  const { challenge, code } = await startSignIn(app, email, password, {
    take: true,
  });
  const res = await verifyCode(app, challenge, code).expect(200);
  const c = setCookies(res);
  return {
    access_token: c.access_token!.value,
    refresh_token: c.refresh_token!.value,
    csrf_token: c.csrf_token!.value,
  };
}

export const sessionIdOf = (jar: Jar) => jar.refresh_token.split(".")[0]!;
