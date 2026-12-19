import { api } from "~/lib/api-client";

import type { TopCategory } from "./types";

/** The whole tree, in menu order. */
export function listCategories(signal?: AbortSignal) {
  return api.get<TopCategory[]>("/categories", { signal });
}
