import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { api, ApiError, session, verification } from "./api-client";

type Call = { url: string; init: RequestInit };

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

let calls: Call[];
let responses: (Response | (() => Response) | Error)[];

function setCookie(value: string) {
  document.cookie = `csrf_token=${value}; path=/`;
}

beforeEach(() => {
  calls = [];
  responses = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string, init: RequestInit) => {
      calls.push({ url, init });
      const next = responses.shift();
      if (next instanceof Error) return Promise.reject(next);
      if (typeof next === "function") return Promise.resolve(next());
      return Promise.resolve(next ?? json(200, { data: null }));
    }),
  );
  vi.spyOn(session, "onSignedOut").mockImplementation(() => {});
});

afterEach(() => {
  document.cookie =
    "csrf_token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT";
  vi.restoreAllMocks();
});

const header = (call: Call | undefined, name: string) =>
  (call?.init.headers as Record<string, string> | undefined)?.[name];

describe("envelope", () => {
  it("calls same-origin /api/v1 and returns data", async () => {
    responses.push(json(200, { data: { id: "1" }, extra: true }));
    await expect(api.get("/me")).resolves.toEqual({ id: "1" });
    expect(calls[0]?.url).toBe("/api/v1/me");
    expect(calls[0]?.init.credentials).toBe("same-origin");
  });

  it("sends the page's locale as Accept-Language", async () => {
    await api.get("/health");
    expect(header(calls[0], "Accept-Language")).toBe("en");
    document.documentElement.lang = "fa";
    await api.get("/health");
    expect(header(calls[1], "Accept-Language")).toBe("fa");
    document.documentElement.lang = "";
  });

  it("returns data and meta together for lists", async () => {
    const meta = { page: 2, limit: 24, total: 30, totalPages: 2 };
    responses.push(json(200, { data: [{ id: "1" }], meta }));
    await expect(api.list("/categories?page=2")).resolves.toEqual({
      data: [{ id: "1" }],
      meta,
    });
  });

  it("returns undefined for 204", async () => {
    setCookie("t");
    responses.push(new Response(null, { status: 204 }));
    await expect(api.post("/auth/logout")).resolves.toBeUndefined();
  });

  it("sends JSON bodies", async () => {
    await api.post("/auth/login", { email: "a@b.co", password: "x" });
    expect(calls[0]?.init.method).toBe("POST");
    expect(calls[0]?.init.body).toBe('{"email":"a@b.co","password":"x"}');
    expect(header(calls[0], "Content-Type")).toBe("application/json");
  });

  it("sends extra headers, and the same ones on a refreshed retry", async () => {
    setCookie("t");
    responses.push(
      json(401, { error: { code: "TOKEN_EXPIRED", message: "x" } }),
      new Response(null, { status: 204 }),
      json(201, { data: { ok: true } }),
    );
    await api.post(
      "/products/1/movements",
      { type: "ship" },
      {
        headers: { "Idempotency-Key": "k-1" },
      },
    );
    expect(header(calls[0], "Idempotency-Key")).toBe("k-1");
    expect(header(calls[2], "Idempotency-Key")).toBe("k-1");
    expect(header(calls[2], "X-CSRF-Token")).toBe("t");
  });

  it("reports upload progress through XMLHttpRequest", async () => {
    setCookie("t");
    const sent: { method: string; url: string; csrf?: string }[] = [];
    vi.stubGlobal(
      "XMLHttpRequest",
      class {
        upload = {
          onprogress: null as ((e: Partial<ProgressEvent>) => void) | null,
          onload: null as (() => void) | null,
        };
        onload: (() => void) | null = null;
        status = 0;
        responseText = "";
        private headers: Record<string, string> = {};
        private target = { method: "", url: "" };
        open(method: string, url: string) {
          this.target = { method, url };
        }
        setRequestHeader(name: string, value: string) {
          this.headers[name] = value;
        }
        getResponseHeader() {
          return null;
        }
        send() {
          sent.push({ ...this.target, csrf: this.headers["X-CSRF-Token"] });
          this.upload.onprogress?.({
            lengthComputable: true,
            loaded: 1,
            total: 4,
          });
          this.upload.onload?.();
          this.status = 200;
          this.responseText = JSON.stringify({ data: { id: "p1" } });
          this.onload?.();
        }
      },
    );
    const progress: number[] = [];
    const file = new File(["x"], "a.png", { type: "image/png" });
    await expect(
      api.upload("/products/1/image", file, (p) => progress.push(p)),
    ).resolves.toEqual({ id: "p1" });
    expect(progress).toEqual([0.25, 1]);
    expect(sent).toEqual([
      { method: "POST", url: "/api/v1/products/1/image", csrf: "t" },
    ]);
    expect(calls).toEqual([]); // not through fetch
  });

  it("uploads a file as multipart, with the CSRF header", async () => {
    setCookie("t");
    const file = new File(["x"], "a.png", { type: "image/png" });
    await api.upload("/products/1/image", file);
    const body = calls[0]?.init.body;
    expect(body).toBeInstanceOf(FormData);
    expect((body as FormData).get("file")).toBeInstanceOf(File);
    // The browser writes the multipart boundary itself.
    expect(header(calls[0], "Content-Type")).toBeUndefined();
    expect(header(calls[0], "X-CSRF-Token")).toBe("t");
  });
});

describe("ApiError", () => {
  it("carries status, code, message, details and requestId", async () => {
    responses.push(
      json(422, {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid input",
          details: { fields: { email: "Enter a valid email", n: 1 } },
          requestId: "req-1",
        },
      }),
    );
    const error = await api.get("/x").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 422,
      code: "VALIDATION_ERROR",
      message: "Invalid input",
      requestId: "req-1",
    });
    expect((error as ApiError).fieldErrors).toEqual({
      email: "Enter a valid email",
    });
  });

  it("keeps the server's message for an unknown code", async () => {
    responses.push(
      json(409, { error: { code: "SOMETHING_NEW", message: "New rule" } }),
    );
    await expect(api.get("/x")).rejects.toMatchObject({
      code: "SOMETHING_NEW",
      message: "New rule",
    });
  });

  it("turns a non-envelope body into a generic error", async () => {
    responses.push(new Response("<html>Bad gateway</html>", { status: 502 }));
    await expect(api.get("/x")).rejects.toMatchObject({
      status: 502,
      code: "UNKNOWN_ERROR",
    });
  });

  it("turns a network failure into NETWORK_ERROR", async () => {
    responses.push(new TypeError("Failed to fetch"));
    await expect(api.get("/x")).rejects.toMatchObject({
      status: 0,
      code: "NETWORK_ERROR",
    });
  });
});

describe("CSRF header", () => {
  it("echoes the csrf_token cookie on state-changing requests", async () => {
    setCookie("tok.sig");
    for (const send of [
      () => api.post("/x"),
      () => api.put("/x"),
      () => api.patch("/x"),
      () => api.delete("/x"),
    ]) {
      await send();
    }
    expect(calls.map((c) => header(c, "X-CSRF-Token"))).toEqual([
      "tok.sig",
      "tok.sig",
      "tok.sig",
      "tok.sig",
    ]);
  });

  it("never sends it on GET", async () => {
    setCookie("tok.sig");
    await api.get("/me");
    expect(header(calls[0], "X-CSRF-Token")).toBeUndefined();
  });

  it("never sends or fetches it for sign-in, which has no session yet", async () => {
    await api.post("/auth/login", {});
    expect(calls).toHaveLength(1);
    expect(header(calls[0], "X-CSRF-Token")).toBeUndefined();
  });

  it("fetches /auth/csrf first when the cookie is missing", async () => {
    responses.push(() => {
      setCookie("fresh.sig");
      return new Response(null, { status: 204 });
    });
    await api.post("/products", {});
    expect(calls.map((c) => c.url)).toEqual([
      "/api/v1/auth/csrf",
      "/api/v1/products",
    ]);
    expect(header(calls[1], "X-CSRF-Token")).toBe("fresh.sig");
  });

  it("fetches the token once for concurrent requests", async () => {
    responses.push(() => {
      setCookie("fresh.sig");
      return new Response(null, { status: 204 });
    });
    await Promise.all([api.post("/a"), api.post("/b"), api.delete("/c")]);
    expect(calls.filter((c) => c.url.endsWith("/auth/csrf"))).toHaveLength(1);
  });
});

const expired = () =>
  json(401, { error: { code: "TOKEN_EXPIRED", message: "Session expired" } });
const revoked = () =>
  json(401, { error: { code: "SESSION_REVOKED", message: "Signed out" } });
const noContent = () => new Response(null, { status: 204 });
const urls = () => calls.map((c) => c.url);

describe("refresh on TOKEN_EXPIRED", () => {
  beforeEach(() => window.history.replaceState(null, "", "/account/orders"));
  afterEach(() => window.history.replaceState(null, "", "/"));

  it("refreshes, then retries the request once", async () => {
    responses.push(expired(), noContent(), json(200, { data: { id: "1" } }));
    await expect(api.get("/me")).resolves.toEqual({ id: "1" });
    expect(urls()).toEqual([
      "/api/v1/me",
      "/api/v1/auth/refresh",
      "/api/v1/me",
    ]);
    expect(calls[1]?.init.method).toBe("POST");
    expect(session.onSignedOut).not.toHaveBeenCalled();
  });

  it("sends no CSRF token with the refresh", async () => {
    setCookie("tok.sig");
    responses.push(expired(), noContent());
    await api.get("/me");
    expect(header(calls[1], "X-CSRF-Token")).toBeUndefined();
  });

  it("runs exactly one refresh for concurrent 401s", async () => {
    let releaseRefresh: () => void = () => {};
    const refreshed = new Promise<void>((resolve) => {
      releaseRefresh = resolve;
    });
    vi.mocked(fetch).mockImplementation((input, init) => {
      const url = String(input);
      calls.push({ url, init: init ?? {} });
      if (url.endsWith("/auth/refresh")) {
        return refreshed.then(noContent);
      }
      const isRetry = calls.filter((c) => c.url === url).length > 1;
      return Promise.resolve(isRetry ? json(200, { data: url }) : expired());
    });

    const results = Promise.all([api.get("/a"), api.get("/b"), api.get("/c")]);
    await vi.waitFor(() => {
      expect(urls().filter((u) => !u.endsWith("refresh"))).toHaveLength(3);
    });
    releaseRefresh();

    await expect(results).resolves.toEqual([
      "/api/v1/a",
      "/api/v1/b",
      "/api/v1/c",
    ]);
    expect(urls().filter((u) => u.endsWith("/auth/refresh"))).toHaveLength(1);
  });

  it("signs out with a returnTo when the refresh fails", async () => {
    responses.push(expired(), revoked());
    await expect(api.get("/orders")).rejects.toMatchObject({
      code: "TOKEN_EXPIRED",
    });
    expect(session.onSignedOut).toHaveBeenCalledTimes(1);
    expect(urls()).toHaveLength(2);
  });

  it("gives up after one retry", async () => {
    responses.push(expired(), noContent(), expired());
    await expect(api.get("/orders")).rejects.toMatchObject({
      code: "TOKEN_EXPIRED",
    });
    expect(urls()).toHaveLength(3);
    expect(session.onSignedOut).toHaveBeenCalledTimes(1);
  });

  it("keeps the session when the refresh hits a network error", async () => {
    responses.push(expired(), new TypeError("Failed to fetch"));
    await expect(api.get("/orders")).rejects.toMatchObject({
      code: "NETWORK_ERROR",
    });
    expect(session.onSignedOut).not.toHaveBeenCalled();
  });

  it("starts a new refresh after the previous one finished", async () => {
    responses.push(expired(), noContent(), json(200, { data: 1 }));
    responses.push(expired(), noContent(), json(200, { data: 2 }));
    await api.get("/x");
    await api.get("/x");
    expect(urls().filter((u) => u.endsWith("/auth/refresh"))).toHaveLength(2);
  });
});

describe("signed out", () => {
  beforeEach(() => window.history.replaceState(null, "", "/fa/account/orders"));
  afterEach(() => window.history.replaceState(null, "", "/"));

  it("stays on a store page when a read finds the session over", async () => {
    window.history.replaceState(null, "", "/stores/techhub");
    responses.push(revoked());
    await expect(api.get("/me/stories")).rejects.toBeInstanceOf(ApiError);
    expect(session.onSignedOut).not.toHaveBeenCalled();
  });

  it.each(["UNAUTHENTICATED", "SESSION_REVOKED"])(
    "hands over to onSignedOut on 401 %s, without a refresh",
    async (code) => {
      responses.push(json(401, { error: { code, message: "x" } }));
      await expect(api.get("/orders")).rejects.toMatchObject({ code });
      expect(session.onSignedOut).toHaveBeenCalledTimes(1);
      expect(urls()).toEqual(["/api/v1/orders"]);
    },
  );

  it("doesn't when asking who is signed in: guests may browse", async () => {
    responses.push(
      json(401, { error: { code: "UNAUTHENTICATED", message: "x" } }),
    );
    await expect(api.get("/me")).rejects.toBeInstanceOf(ApiError);
    expect(session.onSignedOut).not.toHaveBeenCalled();
  });

  it("doesn't on a failed sign-in", async () => {
    responses.push(
      json(401, { error: { code: "INVALID_CREDENTIALS", message: "x" } }),
    );
    await expect(api.post("/auth/login", {})).rejects.toBeInstanceOf(ApiError);
    expect(session.onSignedOut).not.toHaveBeenCalled();
  });

  it("doesn't when signing out of a session that is already over", async () => {
    setCookie("tok.sig");
    responses.push(expired(), revoked());
    await expect(api.post("/auth/logout")).rejects.toBeInstanceOf(ApiError);
    expect(session.onSignedOut).not.toHaveBeenCalled();
  });

  it("doesn't when a story view finds an old session cookie", async () => {
    setCookie("tok.sig");
    responses.push(expired(), revoked());
    await expect(api.post("/stories/s1/view")).rejects.toBeInstanceOf(ApiError);
    expect(session.onSignedOut).not.toHaveBeenCalled();
  });
});

describe("429", () => {
  it("carries Retry-After in seconds", async () => {
    responses.push(
      new Response(
        JSON.stringify({ error: { code: "RATE_LIMITED", message: "x" } }),
        { status: 429, headers: { "Retry-After": "42" } },
      ),
    );
    await expect(api.post("/auth/login", {})).rejects.toMatchObject({
      status: 429,
      code: "RATE_LIMITED",
      retryAfterSeconds: 42,
    });
  });
});

describe("verification", () => {
  const required = () =>
    json(403, {
      error: {
        code: "VERIFICATION_REQUIRED",
        message: "Confirm it's you",
        details: { methods: ["passkey", "app"] },
      },
    });
  afterEach(() => {
    verification.ask = undefined;
  });

  it("asks once for requests checked together, then sends each again", async () => {
    setCookie("t");
    const ask = vi.fn(() => Promise.resolve(true));
    verification.ask = ask;
    responses.push(
      required(),
      required(),
      json(200, { data: 1 }),
      json(200, { data: 2 }),
    );
    await expect(
      Promise.all([api.post("/checkout"), api.post("/wallet/deposits")]),
    ).resolves.toEqual([1, 2]);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(ask).toHaveBeenCalledWith(["passkey", "app"]);
    expect(calls).toHaveLength(4);
  });

  it("keeps the server's error when the check is cancelled", async () => {
    setCookie("t");
    verification.ask = () => Promise.resolve(false);
    responses.push(required());
    await expect(api.post("/checkout")).rejects.toMatchObject({
      status: 403,
      code: "VERIFICATION_REQUIRED",
    });
    expect(calls).toHaveLength(1);
  });

  it("never asks about the check's own calls", async () => {
    setCookie("t");
    const ask = vi.fn(() => Promise.resolve(true));
    verification.ask = ask;
    responses.push(required());
    await expect(api.post("/me/verify", { code: "1" })).rejects.toBeInstanceOf(
      ApiError,
    );
    expect(ask).not.toHaveBeenCalled();
  });
});
