import { tmpdir } from "node:os";
import path from "node:path";
import { createHmac, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

import { afterEach, describe, expect, it, vi } from "vitest";

import { jobs, onJob } from "../../src/lib/drivers/jobs.js";
import {
  consoleOutbox,
  isUndeliverable,
  sendMail,
} from "../../src/lib/drivers/mail.js";
import {
  createFakePaymentDriver,
  createMockGatewayDriver,
} from "../../src/lib/drivers/payment.js";
import {
  createPusherDriver,
  realtime,
} from "../../src/lib/drivers/realtime.js";
import { databaseName } from "../../src/db/connect.js";
import { blobUrl, createLocalDriver } from "../../src/lib/drivers/storage.js";
import { parseTranslations } from "../../src/lib/drivers/translate.js";

afterEach(() => {
  vi.useRealTimers();
});

describe("local drivers", () => {
  it("mail: the console driver keeps what it sent", async () => {
    await sendMail({
      to: "a@b.c",
      subject: "Hi",
      html: "<p>Hi</p>",
      text: "Hi",
    });
    expect(consoleOutbox.at(-1)).toMatchObject({ to: "a@b.c", subject: "Hi" });
  });

  it("storage: writes and deletes files, never user-chosen names", async () => {
    const dir = path.join(tmpdir(), `vendora-storage-${randomUUID()}`);
    const driver = createLocalDriver(dir);
    expect(await driver.keys()).toEqual(new Set()); // no folder yet
    const key = `${randomUUID()}.webp`;
    const file = await driver.put(key, Buffer.from("img"), "image/webp");
    expect(file.url).toBe(`/api/v1/uploads/${key}`);
    expect(await readFile(path.join(dir, key), "utf8")).toBe("img");
    expect(await driver.keys()).toEqual(new Set([key]));
    await driver.delete(key);
    await driver.delete(key); // missing is fine
    await expect(
      driver.put("../evil.webp", Buffer.from(""), ""),
    ).rejects.toThrow();
  });

  it("jobs: the local driver calls the handler after the delay", async () => {
    vi.useFakeTimers();
    const handler = vi.fn(() => Promise.resolve());
    onJob("expire-order", handler);
    await jobs().publish("expire-order", { id: "s1" }, 30);
    vi.advanceTimersByTime(29_000);
    expect(handler).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1_000);
    expect(handler).toHaveBeenCalledWith({ id: "s1" });
  });

  it("realtime: the noop driver accepts and drops events", async () => {
    await expect(
      realtime().publish("private-user-1", "order.updated", { id: "o1" }),
    ).resolves.toBeUndefined();
  });

  it("realtime: the pusher driver signs the socket and channel", () => {
    const driver = createPusherDriver({
      PUSHER_APP_ID: "1",
      PUSHER_KEY: "key",
      PUSHER_SECRET: "secret",
      PUSHER_CLUSTER: "eu",
    });
    const signature = createHmac("sha256", "secret")
      .update("12.34:private-user-1")
      .digest("hex");
    expect(driver.authorize("12.34", "private-user-1")).toEqual({
      auth: `key:${signature}`,
    });
  });

  it("payment: the fake driver succeeds at once and can be re-read", async () => {
    const driver = createFakePaymentDriver();
    const { id, url } = await driver.createIntent({
      amount: 1250,
      orderId: "o1",
      returnUrl: "http://localhost:3000/back",
    });
    expect(url).toBe("http://localhost:3000/back");
    expect(await driver.retrieveIntent(id)).toEqual({
      id,
      amount: 1250,
      status: "succeeded",
    });
    expect(await driver.retrieveIntent("pi_unknown")).toBeUndefined();
  });

  it("payment: the MockGateway driver speaks the Stripe template", async () => {
    const driver = createMockGatewayDriver({
      MOCKGATEWAY_SLUG: "shop",
      MOCKGATEWAY_API_KEY: "sk_test_1",
    });
    const intent = {
      id: "pi_1",
      amount: 1250,
      amount_received: 1250,
      status: "requires_payment_method",
    };
    const answer = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", answer);
    try {
      answer.mockResolvedValueOnce(
        Response.json({
          ...intent,
          next_action: { redirect_to_url: { url: "https://pay.example/1" } },
        }),
      );
      const order = { amount: 1250, orderId: "o1", returnUrl: "http://x/back" };
      expect(await driver.createIntent(order)).toEqual({
        id: "pi_1",
        url: "https://pay.example/1",
      });
      const [url, init] = answer.mock.calls[0]!;
      expect(url).toBe("https://mockgateway.com/api/pg/shop/init");
      expect(JSON.parse(init!.body as string)).toEqual({
        amount: 1250,
        currency: "usd",
        metadata: { order_id: "o1" },
        return_url: "http://x/back",
      });

      // Declined or not tried yet: both can still be paid.
      answer.mockResolvedValueOnce(Response.json(intent));
      expect(await driver.retrieveIntent("pi_1")).toEqual({
        id: "pi_1",
        amount: 1250,
        status: "requires_payment",
      });
      // Every result of its payment page, in our words.
      for (const [raw, ours] of [
        ["succeeded", "succeeded"],
        ["requires_payment_method", "requires_payment"],
        ["requires_action", "pending"],
        ["processing", "pending"],
        ["requires_capture", "pending"],
        ["canceled", "canceled"],
      ]) {
        answer.mockResolvedValueOnce(Response.json({ ...intent, status: raw }));
        expect((await driver.retrieveIntent("pi_1"))?.status).toBe(ours);
      }
      answer.mockResolvedValueOnce(new Response("{}", { status: 404 }));
      expect(await driver.retrieveIntent("pi_2")).toBeUndefined();
      answer.mockResolvedValueOnce(new Response("oops", { status: 500 }));
      await expect(driver.retrieveIntent("pi_1")).rejects.toMatchObject({
        status: 502,
        code: "PAYMENT_PROVIDER_ERROR",
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("translate: Gemini's answer must cover every text in every locale", () => {
    const answer = (fa: string[]) =>
      JSON.stringify({
        lang: "fa",
        en: ["Mug"],
        fa,
        ar: ["كوب"],
        ckb: ["کوپ"],
      });
    expect(parseTranslations(answer(["لیوان"]), 1)).toMatchObject({
      lang: "fa",
      texts: { en: ["Mug"], fa: ["لیوان"] },
    });
    expect(() => parseTranslations(answer([]), 1)).toThrow();
    expect(() => parseTranslations(answer([" "]), 1)).toThrow();
    expect(() => parseTranslations("{}", 1)).toThrow();
  });
});

describe("isUndeliverable", () => {
  it("knows the demo's reserved domains from real ones", () => {
    for (const to of ["user@example.com", "u@shop.example.org", "a@x.test"]) {
      expect(isUndeliverable(to)).toBe(true);
    }
    for (const to of ["me@gmail.com", "a@example.co", "a@notexample.com"]) {
      expect(isUndeliverable(to)).toBe(false);
    }
  });
});

describe("blobUrl", () => {
  it("points at the store named in the token", () => {
    expect(blobUrl("vercel_blob_rw_AbC123_secret", "k.webp")).toBe(
      "https://AbC123.public.blob.vercel-storage.com/k.webp",
    );
  });
});

describe("databaseName", () => {
  it("keeps the URI's database, else vendora, and previews apart", () => {
    expect(databaseName("mongodb://h:1,h:2/shop?replicaSet=rs")).toBe("shop");
    expect(databaseName("mongodb+srv://u:p@c.net/?retryWrites=true")).toBe(
      "vendora",
    );
    expect(databaseName("mongodb+srv://u:p@c.net")).toBe("vendora");
    expect(databaseName("mongodb://h/shop", "preview")).toBe("vendora_preview");
  });
});
