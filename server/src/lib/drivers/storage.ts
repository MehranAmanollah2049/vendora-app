// Uploaded files (PRD §8.3): `STORAGE_DRIVER=local` writes to `UPLOAD_DIR`.
// Vercel Blob and the route that serves local files join with uploads.
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";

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

let cached: StorageDriver | undefined;

export function storage(): StorageDriver {
  return (cached ??= createLocalDriver(getEnv().UPLOAD_DIR));
}
