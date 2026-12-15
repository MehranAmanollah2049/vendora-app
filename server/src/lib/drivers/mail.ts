// Email (PRD §8.3): `MAIL_DRIVER=console` prints each email to the server
// terminal. The SMTP driver joins with auth (phase 01).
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

export function sendMail(message: MailMessage): Promise<void> {
  return consoleDriver.send(message);
}
