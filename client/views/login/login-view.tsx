"use client";

import { Mail01Icon, SquareLock02Icon } from "@hugeicons/core-free-icons";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { Link, useRouter } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { ApiError } from "~/lib/api-client";
import { GoogleButton } from "~/modules/auth/components/google-button";
import { PasskeyButton } from "~/modules/auth/components/passkey-button";
import { TelegramButton } from "~/modules/auth/components/telegram-button";
import { useLogin } from "~/modules/auth/queries";
import { withReturnTo } from "~/modules/auth/return-to";
import { loginSchema, type LoginValues } from "~/modules/auth/schemas";
import { useErrorText } from "~/modules/auth/use-error-text";
import { useReturnTo } from "~/modules/auth/use-return-to";
import { Button } from "~/ui/button";
import { AuthField } from "~/widgets/auth-shell/auth-field";
import { AuthScreen } from "~/widgets/auth-shell/auth-screen";
import { AuthSocial } from "~/widgets/auth-shell/auth-social";
import { authLinkClass, AuthSwitch } from "~/widgets/auth-shell/auth-switch";

/** A failed or cancelled Google sign-in comes back as
 * `/login?error=oauth_failed`: say so once, and drop it from the URL. */
function useGoogleError() {
  const t = useT("auth.errors");
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("error") !== "oauth_failed") return;
    // After this commit: the root layout's Toaster mounts last.
    const timer = setTimeout(() => {
      toast.error(t("googleFailed"));
      url.searchParams.delete("error");
      window.history.replaceState(null, "", url);
    });
    return () => clearTimeout(timer);
  }, [t]);
}

/** `/login` (boards `Auth`, `MobileAuth`): email and password, then the
 * emailed code on `/sign-in-code`. */
export function LoginView() {
  const t = useT("auth");
  const errorText = useErrorText();
  const router = useRouter();
  const returnTo = useReturnTo();
  const login = useLogin();
  useGoogleError();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });
  // Stays busy after a success, until the code page replaces this one.
  const busy = login.isPending || login.isSuccess;

  const onSubmit = handleSubmit((values) => {
    if (busy) return;
    login.mutate(values, {
      onSuccess: () => router.push(withReturnTo("/sign-in-code", returnTo)),
      onError: (error) => {
        if (error instanceof ApiError && error.code === "INVALID_CREDENTIALS") {
          setError("password", { message: "wrong" }, { shouldFocus: true });
        } else {
          toast.error(errorText(error));
        }
      },
    });
  });

  const message = (field: keyof LoginValues) => {
    const key = errors[field]?.message;
    return key && t(`fields.${key}`);
  };

  const social = (
    <>
      <GoogleButton>{t("social.google")}</GoogleButton>
      <TelegramButton />
    </>
  );

  return (
    <AuthScreen
      title={t("signIn.title")}
      lead={t("signIn.lead")}
      onSubmit={onSubmit}
      actions={
        <>
          <Button type="submit" size="lg" loading={busy} className="w-full">
            {t("signIn.submit")}
          </Button>
          <AuthSocial className="-mt-2 max-lg:hidden" top={<PasskeyButton />}>
            {social}
          </AuthSocial>
          <AuthSwitch
            question={t("signIn.newHere")}
            href={withReturnTo("/signup", returnTo)}
          >
            {t("signIn.signUp")}
          </AuthSwitch>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <AuthField
          label={t("fields.email")}
          icon={Mail01Icon}
          type="email"
          autoComplete="username webauthn"
          placeholder="you@example.com"
          error={message("email")}
          {...register("email")}
        />
        <AuthField
          label={t("fields.password")}
          labelEnd={
            <Link href="/forgot-password" className={authLinkClass}>
              {t("signIn.forgot")}
            </Link>
          }
          icon={SquareLock02Icon}
          type="password"
          autoComplete="current-password"
          placeholder={t("fields.passwordHint")}
          error={message("password")}
          {...register("password")}
        />
      </div>
      <AuthSocial className="lg:hidden" top={<PasskeyButton autofill />}>
        {social}
      </AuthSocial>
    </AuthScreen>
  );
}
