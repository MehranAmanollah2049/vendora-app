// Talks to Google's OpenID Connect endpoints (PRD §5): the consent URL, the
// code exchange and the ID token check. Nothing here touches the database
// or HTTP responses.
import { createHash } from "node:crypto";

import { createRemoteJWKSet, jwtVerify } from "jose";

import { API_BASE_PATH } from "../../config/api.js";
import { getEnv } from "../../config/env.js";

export const GOOGLE = {
  authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
  tokenUrl: "https://oauth2.googleapis.com/token",
  jwksUrl: "https://www.googleapis.com/oauth2/v3/certs",
  issuers: ["https://accounts.google.com", "accounts.google.com"],
} as const;

/** A failed step of the flow. The reason goes to the logs, never the URL. */
export class GoogleAuthError extends Error {
  constructor(readonly reason: string) {
    super(`Google sign-in failed: ${reason}`);
    this.name = "GoogleAuthError";
  }
}

/** The person Google vouches for, after every ID token check passed. */
export type GoogleIdentity = {
  /** Google's stable account id (`sub`). */
  googleId: string;
  email: string;
  name: string | null;
};

/** Where Google sends the browser back: on the client's domain, so the
 * cookies set there are first-party (inventory-app ADR 0005). */
function googleRedirectUri(): string {
  return `${new URL(getEnv().APP_URL).origin}${API_BASE_PATH}/auth/google/callback`;
}

/** The PKCE S256 challenge for a code verifier (RFC 7636). */
function pkceChallenge(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}

export function googleAuthorizeUrl(params: {
  state: string;
  nonce: string;
  codeVerifier: string;
}): string {
  const url = new URL(GOOGLE.authorizeUrl);
  url.search = new URLSearchParams({
    client_id: getEnv().GOOGLE_CLIENT_ID,
    redirect_uri: googleRedirectUri(),
    response_type: "code",
    scope: "openid email profile",
    state: params.state,
    nonce: params.nonce,
    code_challenge: pkceChallenge(params.codeVerifier),
    code_challenge_method: "S256",
    // Lets someone with several Google accounts pick the right one.
    prompt: "select_account",
  }).toString();
  return url.toString();
}

let jwks: ReturnType<typeof createRemoteJWKSet> | undefined;

/** Exchanges the code (with its PKCE verifier) and checks the ID token. */
export async function exchangeGoogleCode(params: {
  code: string;
  codeVerifier: string;
  nonce: string;
}): Promise<GoogleIdentity> {
  const env = getEnv();
  let response: Response;
  try {
    response = await fetch(GOOGLE.tokenUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: params.code,
        code_verifier: params.codeVerifier,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: googleRedirectUri(),
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new GoogleAuthError("token endpoint unreachable");
  }
  if (!response.ok) {
    throw new GoogleAuthError(`token endpoint answered ${response.status}`);
  }
  const body = (await response.json().catch(() => null)) as {
    id_token?: unknown;
  } | null;
  if (typeof body?.id_token !== "string") {
    throw new GoogleAuthError("no id_token in the token response");
  }
  return verifyIdToken(body.id_token, params.nonce);
}

/** Signature (Google's published keys), `iss`, `aud`, `exp`, `nonce`, and a
 * verified email. */
async function verifyIdToken(
  idToken: string,
  nonce: string,
): Promise<GoogleIdentity> {
  jwks ??= createRemoteJWKSet(new URL(GOOGLE.jwksUrl));
  let payload: Record<string, unknown>;
  try {
    ({ payload } = await jwtVerify(idToken, jwks, {
      issuer: [...GOOGLE.issuers],
      audience: getEnv().GOOGLE_CLIENT_ID,
      algorithms: ["RS256"],
      clockTolerance: 30,
    }));
  } catch (error) {
    throw new GoogleAuthError(
      `id_token rejected (${(error as Error).name || "invalid"})`,
    );
  }
  if (payload.nonce !== nonce) throw new GoogleAuthError("nonce mismatch");
  if (typeof payload.sub !== "string" || payload.sub === "") {
    throw new GoogleAuthError("id_token has no sub");
  }
  if (typeof payload.email !== "string" || payload.email === "") {
    throw new GoogleAuthError("id_token has no email");
  }
  if (payload.email_verified !== true) {
    throw new GoogleAuthError("email not verified by Google");
  }
  return {
    googleId: payload.sub,
    email: payload.email.trim().toLowerCase(),
    name: typeof payload.name === "string" ? payload.name : null,
  };
}
