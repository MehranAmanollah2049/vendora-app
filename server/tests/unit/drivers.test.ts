import { tmpdir } from "node:os";
import path from "node:path";
import { createHmac, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

import { afterEach, describe, expect, it, vi } from "vitest";

import { jobs, onJob } from "../../src/lib/drivers/jobs.js";
import { consoleOutbox, sendMail } from "../../src/lib/drivers/mail.js";
import {
  createFakePaymentDriver,
  createMockGatewayDriver,
} from "../../src/lib/drivers/payment.js";
import {
  createPusherDriver,
  realtime,
} from "../../src/lib/drivers/realtime.js";
import { createLocalDriver } from "../../src/lib/drivers/storage.js";
import {
  parseTranslations,
  translator,
} from "../../src/lib/drivers/translate.js";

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
    const key = `${randomUUID()}.webp`;
    const file = await driver.put(key, Buffer.from("img"), "image/webp");
    expect(file.url).toBe(`/api/v1/uploads/${key}`);
    expect(await readFile(path.join(dir, key), "utf8")).toBe("img");
    await driver.delete(key);
    await driver.delete(key); // missing is fine
    await expect(
      driver.put("../evil.webp", Buffer.from(""), ""),
    ).rejects.toThrow();
  });

  it("jobs: the local driver calls the handler after the delay", async () => {
    vi.useFakeTimers();
    const handler = vi.fn(() => Promise.resolve());
    onJob("advance", handler);
    await jobs().publish("advance", { id: "s1" }, 30);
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

  it("translate: the fake driver prefixes the locale", async () => {
    const { lang, texts } = await translator().translateAll(["Red mug"]);
    expect(lang).toBe("en");
    expect(texts).toEqual({
      en: ["Red mug"],
      fa: ["[fa] Red mug"],
      ar: ["[ar] Red mug"],
      ckb: ["[ckb] Red mug"],
    });
    expect((await translator().translateAll(["لیوان قرمز"])).lang).toBe("fa");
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
