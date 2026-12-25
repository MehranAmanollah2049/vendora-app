// Demo product images (task 0G): transparent WebP files in seed/images/,
// named after the product's slug (its first color; each other color:
// <slug>--<color>). The runner copies
// them into local storage under a fixed UUID key, so every run gives the same
// URLs.
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { API_BASE_PATH } from "../src/config/api.js";
import type { StorageDriver } from "../src/lib/drivers/storage.js";

// Built into dist/seed/ (the admin's demo reset), the files stay in seed/.
const SOURCE = fileURLToPath(new URL("./images/", import.meta.url));
export const IMAGE_DIR = existsSync(SOURCE)
  ? SOURCE
  : fileURLToPath(new URL("../../seed/images/", import.meta.url));

/** Storage key for an image: a UUID derived from its name (LOCAL_FILE_NAME). */
export function imageKey(name: string): string {
  const h = createHash("sha1").update(`seed-image:${name}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}.webp`;
}

export const imageUrl = (name: string) =>
  `${API_BASE_PATH}/uploads/${imageKey(name)}`;

const fileOf = (name: string) => `${IMAGE_DIR}${name}.webp`;

export const missingImages = (names: string[]) =>
  names.filter((n) => !existsSync(fileOf(n)));

/** Uploads each image storage doesn't have yet (the database was wiped, the
 * files weren't): re-uploading all 910 outlasts a serverless request (13D.3).
 * shortcut: a key comes from the name only, so a photo replaced under the same
 * name stays old in storage; delete its file there, or hash the content into
 * the key if photos get replaced often. */
export async function copyImages(names: string[], store: StorageDriver) {
  const stored = await store.keys();
  for (const name of names) {
    const key = imageKey(name);
    if (stored.has(key)) continue;
    await store.put(key, await readFile(fileOf(name)), "image/webp");
  }
}
