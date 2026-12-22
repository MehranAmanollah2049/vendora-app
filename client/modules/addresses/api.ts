import { api } from "~/lib/api-client";

import type {
  Address,
  AddressInput,
  City,
  Country,
  Place,
  Point,
} from "./types";

/** The default first. */
export function listAddresses(signal?: AbortSignal) {
  return api.get<Address[]>("/addresses", { signal });
}

/** The most likely first. */
export function listCities(signal?: AbortSignal) {
  return api.get<City[]>("/geo/cities", { signal });
}

export function listCountries(signal?: AbortSignal) {
  return api.get<Country[]>("/geo/countries", { signal });
}

/** Changes the address `id`, or adds one without it. */
export function saveAddress({ id, ...body }: AddressInput & { id?: string }) {
  return id
    ? api.patch<Address>(`/addresses/${id}`, body)
    : api.post<Address>("/addresses", body);
}

export function searchPlaces(q: string) {
  return api.get<Place[]>(`/geo/search?q=${encodeURIComponent(q)}`);
}

/** `null` where there is no address, such as the sea. */
export function placeAt({ lat, lng }: Point, signal?: AbortSignal) {
  return api.get<Place | null>(`/geo/reverse?lat=${lat}&lng=${lng}`, {
    signal,
  });
}

export function deleteAddress(id: string) {
  return api.delete<void>(`/addresses/${id}`);
}

export function setDefaultAddress(id: string) {
  return api.post<Address>(`/addresses/${id}/default`);
}
