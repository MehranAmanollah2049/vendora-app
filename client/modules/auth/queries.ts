import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { ApiError, readCookie, session } from "~/lib/api-client";

import {
  fetchMe,
  getChallenge,
  login,
  logout,
  resendCode,
  signup,
  telegramSignIn,
  verifyCode,
} from "./api";
import type { User } from "./types";

export const authKeys = {
  all: ["auth"] as const,
  me: () => [...authKeys.all, "me"] as const,
  challenge: () => [...authKeys.all, "challenge"] as const,
};

/** The signed-in user, or `null` for a guest (PRD §13.2): fresh until a
 * mutation changes it. */
export function useMe() {
  return useQuery<User | null>({
    queryKey: authKeys.me(),
    queryFn: async ({ signal }) => {
      // The CSRF cookie lives exactly as long as the session, so without it
      // nobody is signed in: guests cost no request.
      if (!readCookie("csrf_token")) return null;
      try {
        return (await fetchMe(signal)).user;
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
    staleTime: Infinity,
    retry: false,
  });
}

/** Step one: the password. Seeds the code page with the new challenge. */
export function useLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: login,
    onSuccess: ({ challenge }) =>
      queryClient.setQueryData(authKeys.challenge(), challenge),
  });
}

/** Sign-up, step one. Seeds the code page like `useLogin`. */
export function useSignup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: signup,
    onSuccess: ({ challenge }) =>
      queryClient.setQueryData(authKeys.challenge(), challenge),
  });
}

/** The pending Sign-in code; a `404` means there is none (back to the form).
 * Read fresh on every visit, since it lives in a cookie. */
export function useCodeChallenge() {
  return useQuery({
    queryKey: authKeys.challenge(),
    queryFn: async ({ signal }) => (await getChallenge(signal)).challenge,
    retry: false,
    staleTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

/** A call that signs in: drops what was cached as a guest. */
function useSignIn(mutationFn: (input: string) => Promise<{ user: User }>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: ({ user }) => {
      queryClient.removeQueries({
        predicate: ({ queryKey }) => queryKey[0] !== authKeys.all[0],
      });
      queryClient.setQueryData(authKeys.me(), user);
    },
  });
}

/** Step two: the code. */
export const useVerifyCode = () => useSignIn(verifyCode);

export const useTelegramSignIn = () => useSignIn(telegramSignIn);

export function useResendCode() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: resendCode,
    onSuccess: ({ challenge }) =>
      queryClient.setQueryData(authKeys.challenge(), challenge),
  });
}

/** Sign out. Whatever the server answers, the full page load to /login drops
 * every cached query. */
export function useSignOut() {
  return useMutation({
    mutationFn: logout,
    onSettled: () => session.onSignOut(),
  });
}
