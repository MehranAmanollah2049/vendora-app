import { api } from "~/lib/api-client";

import type { MyRequests, PartnerRequest, SendRequestInput } from "./types";

export function myRequests(signal?: AbortSignal) {
  return api.get<MyRequests>("/requests/me", { signal });
}

export function sendRequest(body: SendRequestInput) {
  return api.post<PartnerRequest>("/requests", body);
}

export function cancelRequest(id: string) {
  return api.post<PartnerRequest>(`/requests/${id}/cancel`);
}
