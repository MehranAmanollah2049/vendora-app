// Email (PRD §8.3): `MAIL_DRIVER=console` prints each email to the server
// terminal; `smtp` sends it through Gmail.
import nodemailer from "nodemailer";

import { getEnv } from "../../config/env.js";
import { logger } from "../logger.js";

/** One email, ready to send: both an HTML and a plain-text body. */
export type MailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
};

export type MailDriver = { send(message: MailMessage): Promise<void> };

const OUTBOX_LIMIT = 50;

/** The last emails the console driver "sent", newest last. Tests read it. */
export const consoleOutbox: MailMessage[] = [];

const consoleDriver: MailDriver = {
  send(message) {
    consoleOutbox.push(message);
    if (consoleOutbox.length > OUTBOX_LIMIT) consoleOutbox.shift();
    logger.info(
      { mail: { to: message.to, subject: message.subject } },
      `email (console driver)\n${message.text}`,
    );
    return Promise.resolve();
  },
};

/** Domains reserved for examples (RFC 2606, RFC 6761): no mail server takes
 * them. */
export const isUndeliverable = (to: string) =>
  /@((.+\.)?example\.(com|net|org)|.+\.(test|example|invalid|localhost))$/i.test(
    to.trim(),
  );

/** Gmail with an app password, over implicit TLS. Timeouts fail fast instead
 * of holding the request open. */
function createSmtpDriver(env: {
  SMTP_USER?: string;
  SMTP_PASS?: string;
  MAIL_FROM?: string;
}): MailDriver {
  const transport = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  return {
    async send(message) {
      // The demo's people (`user@example.com`…) have no mailbox: Gmail would
      // only bounce it back to us.
      if (isUndeliverable(message.to)) return;
      await transport.sendMail({ from: env.MAIL_FROM, ...message });
    },
  };
}

let driver: MailDriver | undefined;

export function sendMail(message: MailMessage): Promise<void> {
  if (!driver) {
    const env = getEnv();
    driver = env.MAIL_DRIVER === "smtp" ? createSmtpDriver(env) : consoleDriver;
  }
  return driver.send(message);
}
