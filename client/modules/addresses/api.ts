import { api } from "~/lib/api-client";

import type { Address, City } from "./types";

/** The default first. */
export function listAddresses(signal?: AbortSignal) {
  return api.get<Address[]>("/addresses", { signal });
}

/** The most likely first. */
export function listCities(signal?: AbortSignal) {
  return api.get<City[]>("/geo/cities", { signal });
}
