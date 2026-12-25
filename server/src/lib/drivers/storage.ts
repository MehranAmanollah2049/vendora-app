// Uploaded files (PRD §8.3): `STORAGE_DRIVER=local` writes to `UPLOAD_DIR`,
// `vercel-blob` to Vercel Blob. Either way a file's URL is
// `/api/v1/uploads/<key>`: `modules/uploads` serves it or redirects to Blob,
// so stored URLs never depend on the driver.
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import { del, put } from "@vercel/blob";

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
};

/** The only names the local driver stores: a random UUID and the format the
 * server wrote. Nothing from the user ever reaches a path. */
export const LOCAL_FILE_NAME =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/;

function assertKey(key: string): void {
  if (!LOCAL_FILE_NAME.test(key)) throw new Error(`Bad storage key: ${key}`);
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
