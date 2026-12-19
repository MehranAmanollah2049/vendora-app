import { consoleOutbox, type MailMessage } from "../../src/lib/drivers/mail.js";

/** Emails the console driver captured, oldest first. Empties the outbox
 * between tests with `clearOutbox`. */
export function sentMail(): MailMessage[] {
  return [...consoleOutbox];
}

export function clearOutbox(): void {
  consoleOutbox.length = 0;
}

/** The last email sent to `to`; fails the test if there is none. */
export function lastMailTo(to: string): MailMessage {
  const mail = consoleOutbox.findLast((m) => m.to === to);
  if (!mail) throw new Error(`No email was sent to ${to}`);
  return mail;
}

/** Removes and returns the last email sent to `to`, so helpers that read
 * one (like `signIn`'s code) don't show up in the test's own counts. */
export function takeMailTo(to: string): MailMessage {
  const mail = lastMailTo(to);
  consoleOutbox.splice(consoleOutbox.lastIndexOf(mail), 1);
  return mail;
}

/** The 6-digit code in a Sign-in code email. */
export function codeIn(mail: MailMessage): string {
  const match = /^(\d{6})$/m.exec(mail.text);
  if (!match) throw new Error("No sign-in code in the email");
  return match[1]!;
}

/** The token in a reset password email's link. */
export function resetTokenIn(mail: MailMessage): string {
  const match = /\/reset-password\?token=([A-Za-z0-9_-]{43})\b/.exec(mail.text);
  if (!match) throw new Error("No reset link in the email");
  return match[1]!;
}
