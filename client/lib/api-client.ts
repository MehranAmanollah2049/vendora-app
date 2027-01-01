// The one way the client talks to the server (PRD §13.1): same-origin
// /api/v1 through the Next.js rewrite, envelope parsing, typed errors, the
// CSRF header, the single-flight refresh and `Accept-Language` from the
// page's locale. Tokens live in httpOnly cookies this code never sees.
import { hasLocale } from "next-intl";

import { localePath, routing, stripLocale, type Locale } from "~/i18n/routing";

export const API_BASE = "/api/v1";
const CSRF_COOKIE = "csrf_token";
const CSRF_HEADER = "X-CSRF-Token";

/** Endpoints called without a usable Session: no CSRF token (PRD §5.11). */
const CSRF_EXEMPT = new Set([
  // Guests search by voice too, and it changes nothing of an account.
  "/search/voice",
  // The same of a guest's cart.
  "/cart/preview",
  "/auth/login",
  "/auth/signup",
  "/auth/telegram",
  "/auth/code/verify",
  "/auth/code/recovery",
  "/auth/code/resend",
  "/auth/passkey/options",
  "/auth/passkey",
  "/auth/refresh",
  "/auth/forgot-password",
  "/auth/reset-password",
  "/auth/reset-password/check",
  "/auth/verify-email",
]);

/** Errors that mean "not signed in any more". */
const SIGNED_OUT_CODES = new Set([
  "UNAUTHENTICATED",
  "TOKEN_EXPIRED",
  "SESSION_REVOKED",
]);

/** Calls whose 401 never sends the user to /login with a returnTo: "who am
 * I?" (a guest may browse the store), a wrong password or code, a refused
 * Telegram sign-in, the refresh itself, signing out (which stays on the
 * page), and what runs in the background, without a click. */
const NO_SIGNED_OUT_HANDOVER = new Set([
  "/me",
  "/auth/login",
  "/auth/signup",
  "/auth/telegram",
  "/auth/code",
  "/auth/code/verify",
  "/auth/code/recovery",
  "/auth/code/resend",
  "/auth/passkey/options",
  "/auth/passkey",
  "/auth/refresh",
  "/auth/logout",
  "/auth/logout-all",
  "/notifications/unread-count",
  "/cart",
  "/cart/merge",
  "/me/store-likes",
  "/visits",
  "/realtime/auth",
]);

/** The same, but only when read: saving one is a click. */
const QUIET_READS = /^(\/addresses|\/products\/\w+\/reviews\/me)$/;

/** Story counters sent on their own (a view, a Shop press): a guest left with
 * an old session cookie keeps watching instead of landing on sign-in. */
const QUIET_WRITES = /^\/stories\/\w+\/(view|click)$/;

/** Only panel pages send a read's 401 to sign-in: anywhere else (the store,
 * a story) the page just turns into its guest version (owner, 2026-12-29). */
const inPanel = () =>
  typeof window !== "undefined" &&
  /^\/(account|seller|admin|checkout)(\/|$)/.test(
    stripLocale(window.location.pathname),
  );

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: Record<string, unknown> | undefined;
  readonly requestId: string | undefined;
  /** From `Retry-After` on a `429` (PRD §5.12). */
  readonly retryAfterSeconds: number | undefined;

  constructor(init: {
    status: number;
    code: string;
    message: string;
    details?: Record<string, unknown>;
    requestId?: string;
    retryAfterSeconds?: number;
  }) {
    super(init.message);
    this.name = "ApiError";
    this.status = init.status;
    this.code = init.code;
    this.details = init.details;
    this.requestId = init.requestId;
    this.retryAfterSeconds = init.retryAfterSeconds;
  }

  /** `422` field messages (`details.fields`), keyed by field name. */
  get fieldErrors(): Record<string, string> {
    const fields = this.details?.fields;
    if (typeof fields !== "object" || fields === null) return {};
    return Object.fromEntries(
      Object.entries(fields).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string",
      ),
    );
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** Builds an ApiError from any response. Unknown codes keep the server's
 * message (PRD §7.5); a body that isn't our envelope becomes a generic one. */
function toApiError(
  status: number,
  body: unknown,
  retryAfterSeconds?: number,
): ApiError {
  const error = isRecord(body) ? body.error : undefined;
  if (isRecord(error) && typeof error.code === "string") {
    return new ApiError({
      retryAfterSeconds,
      status,
      code: error.code,
      message:
        typeof error.message === "string"
          ? error.message
          : "Something went wrong",
      details: isRecord(error.details) ? error.details : undefined,
      requestId:
        typeof error.requestId === "string" ? error.requestId : undefined,
    });
  }
  return new ApiError({
    retryAfterSeconds,
    status,
    code: "UNKNOWN_ERROR",
    message: "Something went wrong. Try again.",
  });
}

// `document.cookie` is slow to read, and query `enabled` checks and
// snapshots read it on every render: one read per task (a story change made
// hundreds, ~100ms). Cleared after the task, or by `forgetCookies`.
let jar: string | null = null;

/** After writing `document.cookie`: the next read sees it. */
export function forgetCookies() {
  jar = null;
}

export function readCookie(name: string): string | undefined {
  if (typeof document === "undefined") return undefined;
  if (jar === null) {
    jar = document.cookie;
    queueMicrotask(forgetCookies);
  }
  for (const part of jar.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return undefined;
}

let csrfRequest: Promise<void> | undefined;

/** Fetches a CSRF token once, however many requests ask at the same time. */
function fetchCsrfToken(): Promise<void> {
  csrfRequest ??= send("GET", "/auth/csrf").then(
    () => {
      csrfRequest = undefined;
    },
    (error: unknown) => {
      csrfRequest = undefined;
      throw error;
    },
  );
  return csrfRequest;
}

/** Public counters guests add to: product views and story Shop presses. */
const VIEWS =
  /^\/(products\/\w+\/views|stories\/\w+\/click|stories\/comments\/\w+\/like)$/;

async function csrfHeader(
  method: Method,
  path: string,
): Promise<Record<string, string>> {
  if (method === "GET" || CSRF_EXEMPT.has(path) || VIEWS.test(path)) return {};
  if (!readCookie(CSRF_COOKIE)) await fetchCsrfToken();
  const token = readCookie(CSRF_COOKIE);
  return token ? { [CSRF_HEADER]: token } : {};
}

/** `Retry-After` in seconds (the server sends seconds, never a date). */
function retryAfter(res: Response): number | undefined {
  const value = Number(res.headers.get("Retry-After"));
  return Number.isFinite(value) && value > 0 ? Math.ceil(value) : undefined;
}

/** The page's locale, from `<html lang>` (set by the locale layout). */
export function currentLocale(): Locale {
  const lang =
    typeof document === "undefined" ? undefined : document.documentElement.lang;
  return hasLocale(routing.locales, lang) ? lang : routing.defaultLocale;
}

/** Where the user goes when the session is over: a full page load on purpose,
 * it drops every cached query and any in-memory state of the signed-out
 * session (PRD §13.2). */
export const session = {
  /** The session ended by itself: sign in again and come back here. */
  onSignedOut(): void {
    const here = window.location.pathname + window.location.search;
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(
      `${localePath(currentLocale(), "/login")}?returnTo=${encodeURIComponent(here)}`,
    );
  },
};

let refreshRequest: Promise<boolean> | undefined;

/**
 * Refreshes the session once, however many requests found their access
 * token expired at the same time (PRD §13.2). Resolves true when the
 * session lives on, false when the server said it is over. Network errors
 * reject: the session may still be fine.
 */
function refreshSession(): Promise<boolean> {
  refreshRequest ??= send("POST", "/auth/refresh")
    .then(
      () => true,
      (error: unknown) => {
        if (error instanceof ApiError && error.status === 401) return false;
        throw error;
      },
    )
    .finally(() => {
      refreshRequest = undefined;
    });
  return refreshRequest;
}

type Options = {
  body?: unknown;
  signal?: AbortSignal;
  /** Return the whole `{ data, meta }` envelope instead of `data`. */
  envelope?: boolean;
  /** Upload progress, 0 to 1. Sends through XMLHttpRequest: `fetch` can't
   * report how much of the body has gone. */
  onUploadProgress?: (progress: number) => void;
  /** Extra request headers, e.g. `Idempotency-Key` (PRD §4.4). */
  headers?: Record<string, string>;
};

/** The same request as `fetch`, through XMLHttpRequest so the upload's
 * progress can be followed. Resolves to an ordinary `Response`. */
function sendWithProgress(
  method: Method,
  url: string,
  headers: Record<string, string>,
  body: XMLHttpRequestBodyInit | undefined,
  onProgress: (progress: number) => void,
): Promise<Response> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url);
    for (const [name, value] of Object.entries(headers)) {
      xhr.setRequestHeader(name, value);
    }
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(event.loaded / event.total);
      }
    };
    xhr.upload.onload = () => onProgress(1);
    xhr.onload = () => {
      const retry = xhr.getResponseHeader("Retry-After");
      const empty = xhr.status === 204 || xhr.responseText === "";
      resolve(
        new Response(empty ? null : xhr.responseText, {
          status: xhr.status,
          headers: retry ? { "Retry-After": retry } : {},
        }),
      );
    };
    xhr.onerror = () => reject(new TypeError("Network request failed"));
    xhr.onabort = xhr.onerror;
    xhr.send(body ?? null);
  });
}

/** The `meta` of a paginated list (PRD §7.1). */
export type PageMeta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

/** One page of a list endpoint. */
export type Paginated<T, M = PageMeta> = { data: T[]; meta: M };

/** Reads the page asked for while its HTML was still loading (`EarlyReads`
 * in modules/auth/components/session-script.tsx), so a signed-in page
 * doesn't wait for its JavaScript to ask. Each serves one finished request
 * while fresh (a copy each time, so an attempt cancelled on the way doesn't
 * use it up); anything later, like a retry after a refresh, asks again. */
const earlyReads = () =>
  (
    globalThis as {
      __early?: { at: number; reads: Record<string, Promise<Response>> };
    }
  ).__early;
function peekEarly(path: string): Promise<Response> | undefined {
  const early = earlyReads();
  const read = early?.reads[path];
  if (!early || !read || Date.now() - early.at > 10_000) return undefined;
  return read.then((res) => res.clone());
}

async function send(
  method: Method,
  path: string,
  options: Options = {},
): Promise<unknown> {
  const headers: Record<string, string> = {
    ...options.headers,
    Accept: "application/json",
    // Catalog text comes back already in this locale (PRD §7.1).
    "Accept-Language": currentLocale(),
    ...(await csrfHeader(method, path)),
  };
  // A FormData body (a file upload) sets its own multipart Content-Type,
  // boundary included, and a Blob its own type; everything else is JSON.
  const raw =
    options.body instanceof FormData || options.body instanceof Blob
      ? options.body
      : undefined;
  if (options.body !== undefined && !raw) {
    headers["Content-Type"] = "application/json";
  }

  const body =
    options.body === undefined
      ? undefined
      : (raw ?? JSON.stringify(options.body));

  let res: Response;
  try {
    const early = method === "GET" ? peekEarly(path) : undefined;
    res = early
      ? await early.catch(() => fetch(`${API_BASE}${path}`, { headers }))
      : options.onUploadProgress
        ? await sendWithProgress(
            method,
            `${API_BASE}${path}`,
            headers,
            body,
            options.onUploadProgress,
          )
        : await fetch(`${API_BASE}${path}`, {
            method,
            headers,
            body,
            credentials: "same-origin",
            cache: "no-store",
            signal: options.signal,
          });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new ApiError({
      status: 0,
      code: "NETWORK_ERROR",
      message: "Can't reach the server. Check your connection and try again.",
    });
  }

  if (res.status === 204) return undefined;
  const parsed: unknown = await res.json().catch(() => undefined);
  if (method === "GET" && !options.signal?.aborted) {
    delete earlyReads()?.reads[path];
  }
  if (!res.ok) throw toApiError(res.status, parsed, retryAfter(res));
  if (!isRecord(parsed)) return undefined;
  return options.envelope ? parsed : parsed.data;
}

/**
 * "Confirm it's you" before payments and account changes (PRD §5): set by
 * `VerifyProvider`, it resolves true once a check passed. Without it a `403
 * VERIFICATION_REQUIRED` reaches the caller as is.
 */
export const verification: {
  ask?: (methods: string[]) => Promise<boolean>;
} = {};

let verifying: Promise<boolean> | undefined;

/** One dialog, however many requests asked at the same time. */
function askToVerify(error: ApiError): Promise<boolean> {
  const methods = error.details?.methods;
  verifying ??= (
    verification.ask?.(Array.isArray(methods) ? methods.map(String) : []) ??
    Promise.resolve(false)
  ).finally(() => {
    verifying = undefined;
  });
  return verifying;
}

/** A checked request the check itself doesn't answer. */
const needsCheck = (error: unknown, path: string): error is ApiError =>
  error instanceof ApiError &&
  error.status === 403 &&
  error.code === "VERIFICATION_REQUIRED" &&
  !path.startsWith("/me/verify");

const isSignedOutError = (error: unknown): error is ApiError =>
  error instanceof ApiError &&
  error.status === 401 &&
  SIGNED_OUT_CODES.has(error.code);

/**
 * Sends a request and returns the envelope's `data`. An expired access
 * token is refreshed once and the request retried once. When the session is
 * over, hands over to `session.onSignedOut` (except for the calls in
 * `NO_SIGNED_OUT_HANDOVER`).
 */
async function request<T>(
  method: Method,
  path: string,
  options?: Options,
): Promise<T> {
  try {
    return (await sendWithCheck(method, path, options)) as T;
  } catch (error) {
    const quiet =
      NO_SIGNED_OUT_HANDOVER.has(path) ||
      QUIET_WRITES.test(path) ||
      (method === "GET" && (QUIET_READS.test(path) || !inPanel()));
    if (isSignedOutError(error) && !quiet) {
      session.onSignedOut();
    }
    throw error;
  }
}

/** A checked request that wasn't allowed yet is sent again, once, after the
 * person passes the check; cancelling keeps the server's error. */
async function sendWithCheck(
  method: Method,
  path: string,
  options?: Options,
): Promise<unknown> {
  try {
    return await sendWithRefresh(method, path, options);
  } catch (error) {
    if (!needsCheck(error, path) || !(await askToVerify(error))) throw error;
  }
  return sendWithRefresh(method, path, options);
}

async function sendWithRefresh(
  method: Method,
  path: string,
  options?: Options,
): Promise<unknown> {
  try {
    return await send(method, path, options);
  } catch (error) {
    const expired =
      error instanceof ApiError &&
      error.status === 401 &&
      error.code === "TOKEN_EXPIRED" &&
      path !== "/auth/refresh";
    if (!expired) throw error;
    // The session is over: report the original error as signed out.
    if (!(await refreshSession())) throw error;
  }
  // Retried once; a second TOKEN_EXPIRED is final.
  return send(method, path, options);
}

export const api = {
  get: <T>(path: string, options?: Pick<Options, "signal">) =>
    request<T>("GET", path, options),
  /** A paginated list: `data` and `meta` together (PRD §7.1). */
  list: <T, M = PageMeta>(path: string, options?: Pick<Options, "signal">) =>
    request<Paginated<T, M>>("GET", path, { ...options, envelope: true }),
  post: <T>(
    path: string,
    body?: unknown,
    options?: Pick<Options, "headers" | "envelope">,
  ) => request<T>("POST", path, { ...options, body }),
  put: <T>(path: string, body?: unknown, options?: Pick<Options, "signal">) =>
    request<T>("PUT", path, { ...options, body }),
  patch: <T>(path: string, body?: unknown) =>
    request<T>("PATCH", path, { body }),
  delete: <T>(path: string) => request<T>("DELETE", path),
  /** One file as `multipart/form-data`, in the `file` field, with its
   * upload progress (0 to 1) when asked. */
  upload: <T>(
    path: string,
    file: File,
    onUploadProgress?: (progress: number) => void,
  ) => {
    const body = new FormData();
    body.append("file", file);
    return request<T>("POST", path, { body, onUploadProgress });
  },
};
