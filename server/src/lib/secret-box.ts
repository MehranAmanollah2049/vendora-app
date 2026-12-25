// Encrypts small secrets kept in the database (the authenticator-app secret,
// PRD §5) with AES-256-GCM: a leaked database alone can't make codes.
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/** `iv.tag.ciphertext`, each base64url. */
export function sealSecret(plain: string, key: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data]
    .map((b) => b.toString("base64url"))
    .join(".");
}

/** Throws when the box was changed or sealed with another key. */
export function openSecret(sealed: string, key: Buffer): string {
  const [iv, tag, data] = sealed
    .split(".")
    .map((p) => Buffer.from(p, "base64url"));
  const decipher = createDecipheriv("aes-256-gcm", key, iv!);
  decipher.setAuthTag(tag!);
  return Buffer.concat([decipher.update(data!), decipher.final()]).toString(
    "utf8",
  );
}
