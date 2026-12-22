import {
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";

import type { Locale } from "~/i18n/routing";
import { ApiError, readCookie } from "~/lib/api-client";
import { PERSONAL } from "~/lib/query-client";

import {
  changeEmail,
  changePassword,
  checkResetLink,
  connectTelegram,
  disconnect,
  endSession,
  fetchMe,
  fetchSecurity,
  fetchSessions,
  logoutOthers,
  uploadAvatar,
  forgotPassword,
  getChallenge,
  login,
  logout,
  resendCode,
  resetPassword,
  signup,
  telegramSignIn,
  updateMe,
  verifyCode,
} from "./api";
import type { User } from "./types";
import { useErrorText } from "./use-error-text";

export const authKeys = {
  all: ["auth"] as const,
  me: () => [...authKeys.all, "me"] as const,
  challenge: () => [...authKeys.all, "challenge"] as const,
  resetLink: (token: string) => [...authKeys.all, "reset-link", token] as const,
  security: () => [...authKeys.all, "security"] as const,
  sessions: () => [...authKeys.all, "sessions"] as const,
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

/** Saves a picked language on the profile; does nothing for a guest. The page
 * has switched already, so a failure needs no message. */
export function useSaveLocale() {
  const queryClient = useQueryClient();
  const { data: me } = useMe();
  const { mutate } = useMutation({
    mutationFn: updateMe,
    onSuccess: ({ user }) => queryClient.setQueryData(authKeys.me(), user),
  });
  return (locale: Locale) => {
    if (me) mutate({ locale });
  };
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

/** Another person from here on (or nobody): drops what was cached before. */
function switchUser(queryClient: QueryClient, user: User | null) {
  queryClient.removeQueries({
    predicate: ({ queryKey, meta }) =>
      queryKey[0] !== authKeys.all[0] && !meta?.personal,
  });
  queryClient.setQueryData(authKeys.me(), user);
  // Removing would leave what is on screen showing the last person's (a liked
  // store, filled hearts): a reset empties it and asks again for the new one.
  void queryClient.resetQueries({
    predicate: ({ meta }) => meta?.personal === true,
  });
}

/** A call that signs in. */
function useSignIn(mutationFn: (input: string) => Promise<{ user: User }>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: ({ user }) => switchUser(queryClient, user),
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

export const useForgotPassword = () =>
  useMutation({ mutationFn: forgotPassword });

/** The email a reset link belongs to; checked once per page load. */
export function useResetLink(token: string | null | undefined) {
  return useQuery({
    queryKey: authKeys.resetLink(token ?? ""),
    queryFn: token
      ? async () => (await checkResetLink(token)).email
      : skipToken,
    retry: false,
    staleTime: Infinity,
  });
}

/** The server also signs this browser out. */
export function useResetPassword() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: resetPassword,
    onSuccess: () => switchUser(queryClient, null),
  });
}

/** Sign out and stay on the page, which turns into its guest version. */
export function useSignOut() {
  const queryClient = useQueryClient();
  const errorText = useErrorText();
  return useMutation({
    mutationFn: () => logout(),
    onSuccess: () => switchUser(queryClient, null),
    onError: (error) => {
      // The session was over already: that is signed out too.
      if (error instanceof ApiError && error.status === 401) {
        switchUser(queryClient, null);
      } else toast.error(errorText(error));
    },
  });
}

/** Password, pending email and connected accounts (Profile & security). */
export function useSecurity() {
  return useQuery({
    queryKey: authKeys.security(),
    queryFn: ({ signal }) => fetchSecurity(signal),
    meta: PERSONAL,
  });
}

export function useSessions() {
  return useQuery({
    queryKey: authKeys.sessions(),
    queryFn: ({ signal }) => fetchSessions(signal),
    meta: PERSONAL,
  });
}

/** Saves name, language and photo; a new photo is uploaded first. */
export function useSaveProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      photo,
      ...input
    }: {
      name: string;
      locale: Locale;
      /** A new file, `null` to remove, `undefined` to keep. */
      photo: File | null | undefined;
    }) =>
      updateMe({
        ...input,
        ...(photo !== undefined && {
          avatarUrl: photo && (await uploadAvatar(photo)).url,
        }),
      }),
    onSuccess: ({ user }) => queryClient.setQueryData(authKeys.me(), user),
  });
}

/** A mutation that changes what the security panels show. */
function useSecurityChange<T>(
  mutationFn: (input: T) => Promise<unknown>,
  key: () => readonly string[] = authKeys.security,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () => queryClient.invalidateQueries({ queryKey: key() }),
  });
}

export const useChangePassword = () =>
  useSecurityChange(changePassword, authKeys.sessions);
export const useChangeEmail = () => useSecurityChange(changeEmail);
export const useConnectTelegram = () => useSecurityChange(connectTelegram);
export const useDisconnect = () => useSecurityChange(disconnect);
export const useEndSession = () =>
  useSecurityChange(endSession, authKeys.sessions);
export const useLogoutOthers = () =>
  useSecurityChange(logoutOthers, authKeys.sessions);
