"use client";

import { Mail01Icon, UserIcon } from "@hugeicons/core-free-icons";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { useRouter } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { ApiError } from "~/lib/api-client";
import { GoogleButton } from "~/modules/auth/components/google-button";
import { useSignup } from "~/modules/auth/queries";
import { withReturnTo } from "~/modules/auth/return-to";
import { signupSchema, type SignupValues } from "~/modules/auth/schemas";
import { useErrorText } from "~/modules/auth/use-error-text";
import { useReturnTo } from "~/modules/auth/use-return-to";
import { Button } from "~/ui/button";
import { AuthField } from "~/widgets/auth-shell/auth-field";
import { AuthScreen } from "~/widgets/auth-shell/auth-screen";
import { AuthSocial } from "~/widgets/auth-shell/auth-social";
import { AuthSwitch } from "~/widgets/auth-shell/auth-switch";
import { NewPasswordField } from "~/widgets/auth-shell/new-password-field";

/** `/signup` (board `AuthSignup`): name, email and a new password, then the
 * emailed code on `/sign-in-code`. A taken email goes there too: the server
 * never says which. */
export function SignupView() {
  const t = useT("auth");
  const errorText = useErrorText();
  const router = useRouter();
  const returnTo = useReturnTo();
  const signup = useSignup();
  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors },
  } = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: { name: "", email: "", password: "" },
  });
  const password = useWatch({ control, name: "password" });
  // Stays busy after a success, until the code page replaces this one.
  const busy = signup.isPending || signup.isSuccess;

  const onSubmit = handleSubmit((values) => {
    if (busy) return;
    signup.mutate(values, {
      onSuccess: () => router.push(withReturnTo("/sign-in-code", returnTo)),
      onError: (error) => {
        // The one rule only the server can check.
        if (error instanceof ApiError && error.fieldErrors.password) {
          setError(
            "password",
            { message: "passwordCommon" },
            { shouldFocus: true },
          );
        } else {
          toast.error(errorText(error));
        }
      },
    });
  });

  const message = (field: keyof SignupValues) => {
    const key = errors[field]?.message;
    return key && t(`fields.${key}`);
  };

  const social = <GoogleButton>{t("signUp.google")}</GoogleButton>;

  return (
    <AuthScreen
      title={t("signUp.title")}
      lead={t("signUp.lead")}
      onSubmit={onSubmit}
      actions={
        <>
          <Button type="submit" size="lg" loading={busy} className="w-full">
            {t("signUp.submit")}
          </Button>
          <AuthSocial className="-mt-2 max-lg:hidden">{social}</AuthSocial>
          <AuthSwitch
            question={t("signUp.haveAccount")}
            href={withReturnTo("/login", returnTo)}
          >
            {t("signUp.signIn")}
          </AuthSwitch>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <AuthField
          label={t("fields.name")}
          icon={UserIcon}
          autoComplete="name"
          placeholder={t("fields.nameHint")}
          error={message("name")}
          {...register("name")}
        />
        <AuthField
          label={t("fields.email")}
          icon={Mail01Icon}
          type="email"
          autoComplete="username"
          placeholder="you@example.com"
          error={message("email")}
          {...register("email")}
        />
        <NewPasswordField
          label={t("fields.password")}
          value={password}
          error={message("password")}
          {...register("password")}
        />
      </div>
      <AuthSocial className="lg:hidden">{social}</AuthSocial>
    </AuthScreen>
  );
}
