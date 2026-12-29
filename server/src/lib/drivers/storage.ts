// Uploaded files (PRD §8.3): `STORAGE_DRIVER=local` writes to `UPLOAD_DIR`,
// `vercel-blob` to Vercel Blob. Either way a file's URL is
// `/api/v1/uploads/<key>`: `modules/uploads` serves it or redirects to Blob,
// so stored URLs never depend on the driver.
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import { del, list, put } from "@vercel/blob";

import { API_BASE_PATH } from "../../config/api.js";
import { getEnv } from "../../config/env.js";

export type StoredFile = {
  /** The driver's own name for the file. Stays on the server. */
  key: string;
  /** Where the browser loads it from. */
  url: string;
};

export type StorageDriver = {
  /** Stores `data` under `key`, replacing nothing: keys are always new. */
  put(key: string, data: Buffer, contentType: string): Promise<StoredFile>;
  /** Removes the file. A missing file is not an error. */
  delete(key: string): Promise<void>;
  /** Every key stored, so the demo reset uploads only what's missing. */
  keys(): Promise<Set<string>>;
};

/** An image's name: a random UUID and the format the server wrote. Nothing
 * from the user ever reaches a path. */
export const LOCAL_FILE_NAME =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/;

/** Every name the server stores: images, and story videos (14B). */
export const STORED_FILE_NAME =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|mp4|mov)$/;

function assertKey(key: string): void {
  if (!STORED_FILE_NAME.test(key)) throw new Error(`Bad storage key: ${key}`);
}

export function createLocalDriver(dir: string): StorageDriver {
  const root = path.resolve(dir);
  return {
    async put(key, data) {
      assertKey(key);
      await mkdir(root, { recursive: true });
      // `wx`: never overwrite an existing file.
      await writeFile(path.join(root, key), data, { flag: "wx" });
      return { key, url: `${API_BASE_PATH}/uploads/${key}` };
    },
    async delete(key) {
      assertKey(key);
      await rm(path.join(root, key), { force: true });
    },
    async keys() {
      return new Set(await readdir(root).catch(() => []));
    },
  };
}

/** Where Blob serves `key`: the store id is the token's 4th `_` part, as
 * `@vercel/blob` itself reads it. */
export function blobUrl(token: string, key: string): string {
  return `https://${token.split("_")[3]}.public.blob.vercel-storage.com/${key}`;
}

export function createBlobDriver(token: string): StorageDriver {
  return {
    async put(key, data, contentType) {
      assertKey(key);
      await put(key, data, {
        access: "public",
        token,
        contentType,
        addRandomSuffix: false,
        cacheControlMaxAge: 31536000,
      });
      return { key, url: `${API_BASE_PATH}/uploads/${key}` };
    },
    async delete(key) {
      assertKey(key);
      await del(blobUrl(token, key), { token });
    },
    async keys() {
      const found = new Set<string>();
      let cursor: string | undefined;
      do {
        const page = await list({ token, cursor, limit: 1000 });
        for (const b of page.blobs) found.add(b.pathname);
        cursor = page.cursor;
      } while (cursor);
      return found;
    },
  };
}

let cached: StorageDriver | undefined;

export function storage(): StorageDriver {
  const env = getEnv();
  return (cached ??=
    env.STORAGE_DRIVER === "vercel-blob"
      ? createBlobDriver(env.BLOB_READ_WRITE_TOKEN!)
      : createLocalDriver(env.UPLOAD_DIR));
}
