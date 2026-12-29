import { startAuthentication } from "@simplewebauthn/browser";
import {
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
  type UseQueryResult,
} from "@tanstack/react-query";
import { toast } from "sonner";

import { useHydrated } from "~/hooks/use-hydrated";
import type { Locale } from "~/i18n/routing";
import { ApiError, readCookie } from "~/lib/api-client";
import { PERSONAL } from "~/lib/query-client";

import {
  disableTwoFactor,
  enableTwoFactor,
  fetchPasskeys,
  newRecoveryCodes,
  passkeySignIn,
  passkeySignInOptions,
  removePasskey,
  renamePasskey,
  startTwoFactorSetup,
  verifyRecoveryCode,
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
  passkeys: () => [...authKeys.all, "passkeys"] as const,
};

/** What `useMe` gives while React hydrates: what the server drew with. */
const HYDRATING = {
  data: undefined,
  isPending: true,
  isLoading: true,
  isSuccess: false,
  isError: false,
  error: null,
  status: "pending",
} as unknown as UseQueryResult<User | null>;

/** The signed-in user, or `null` for a guest (PRD §13.2): fresh until a
 * mutation changes it. Pending while the page hydrates, as on the server:
 * a part hydrating after the header fetched it (a Suspense boundary) would
 * otherwise draw the user where the server drew a skeleton. */
export function useMe(): UseQueryResult<User | null> {
  const hydrated = useHydrated();
  const query = useQuery<User | null>({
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
  return hydrated ? query : HYDRATING;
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
function useSignIn<I>(mutationFn: (input: I) => Promise<{ user: User }>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: ({ user }) => switchUser(queryClient, user),
  });
}

/** Step two: the code. */
export const useVerifyCode = () => useSignIn(verifyCode);

/** A recovery code instead of the app's code. */
export const useVerifyRecoveryCode = () => useSignIn(verifyRecoveryCode);

/** Signs in, or (2FA on) seeds the code page with the app-code challenge. */
export function useTelegramSignIn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: telegramSignIn,
    onSuccess: (data) =>
      "user" in data
        ? switchUser(queryClient, data.user)
        : queryClient.setQueryData(authKeys.challenge(), data.challenge),
  });
}

/** Signs in with a passkey: the device asks for the face or
 * fingerprint. `autofill` waits for the person to pick one in the email
 * field's suggestions instead of opening the prompt. */
/** The device's answer signs in (the options were fetched ahead). */
export const useFinishPasskeySignIn = () => useSignIn(passkeySignIn);

export const usePasskeySignIn = () =>
  useSignIn(async (autofill?: boolean) => {
    const { options } = await passkeySignInOptions();
    return passkeySignIn(
      await startAuthentication({
        optionsJSON: options,
        useBrowserAutofill: !!autofill,
      }),
    );
  });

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
function useSecurityChange<T, O>(
  mutationFn: (input: T) => Promise<O>,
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

/** Turns on 2FA, makes new recovery codes and turns it off: each changes
 * what Profile shows. */
export const useStartTwoFactorSetup = () =>
  useMutation({ mutationFn: startTwoFactorSetup });
export const useEnableTwoFactor = () => useSecurityChange(enableTwoFactor);
export const useNewRecoveryCodes = () => useSecurityChange(newRecoveryCodes);
export const useDisableTwoFactor = () => useSecurityChange(disableTwoFactor);

export function usePasskeys() {
  return useQuery({
    queryKey: authKeys.passkeys(),
    queryFn: ({ signal }) => fetchPasskeys(signal),
    meta: PERSONAL,
  });
}

/** A passkey change: the list and the check's methods change with it. */
function usePasskeyChange<I, O>(mutationFn: (input: I) => Promise<O>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: authKeys.passkeys() }),
        queryClient.invalidateQueries({ queryKey: authKeys.security() }),
      ]),
  });
}

/** After a passkey was added (or one added was undone): the list and the
 * check's methods are read again. */
export function useRefreshPasskeys() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: authKeys.passkeys() }),
      queryClient.invalidateQueries({ queryKey: authKeys.security() }),
    ]);
}
export const useRenamePasskey = () => usePasskeyChange(renamePasskey);
export const useRemovePasskey = () => usePasskeyChange(removePasskey);
