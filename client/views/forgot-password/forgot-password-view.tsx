"use client";

import { Mail01Icon } from "@hugeicons/core-free-icons";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { useT } from "~/i18n/use-t";
import { maskEmail } from "~/modules/auth/mask-email";
import { useForgotPassword } from "~/modules/auth/queries";
import { forgotSchema, type ForgotValues } from "~/modules/auth/schemas";
import { useErrorText } from "~/modules/auth/use-error-text";
import { Button } from "~/ui/button";
import { AuthField } from "~/widgets/auth-shell/auth-field";
import { AuthNotice } from "~/widgets/auth-shell/auth-notice";
import { AuthScreen } from "~/widgets/auth-shell/auth-screen";
import { AuthLink } from "~/widgets/auth-shell/auth-switch";

/** `/forgot-password` (board `Auth`, forgot step): asks for a reset link.
 * The answer is the same for every email, so nobody learns which ones have
 * an account. */
export function ForgotPasswordView() {
  const t = useT("auth");
  const errorText = useErrorText();
  const forgot = useForgotPassword();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotValues>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: "" },
  });

  if (forgot.isSuccess) {
    return (
      <AuthNotice
        icon={Mail01Icon}
        tone="mail"
        title={t("forgot.sentTitle")}
        lead={t.rich("forgot.sentLead", {
          email: () => (
            <bdi dir="ltr" className="text-foreground font-semibold">
              {maskEmail(forgot.variables.email)}
            </bdi>
          ),
        })}
      >
        <AuthLink href="/login" className="text-sm">
          {t("forgot.back")}
        </AuthLink>
      </AuthNotice>
    );
  }

  const emailError = errors.email?.message;
  return (
    <AuthScreen
      backHref="/login"
      title={t("forgot.title")}
      lead={t("forgot.lead")}
      onSubmit={handleSubmit((values) => {
        if (forgot.isPending) return;
        forgot.mutate(forgotSchema.parse(values), {
          onError: (error) => toast.error(errorText(error)),
        });
      })}
      actions={
        <Button
          type="submit"
          size="lg"
          loading={forgot.isPending}
          className="w-full"
        >
          {t("forgot.submit")}
        </Button>
      }
    >
      <AuthField
        label={t("fields.email")}
        icon={Mail01Icon}
        type="email"
        autoComplete="username"
        placeholder="you@example.com"
        error={emailError && t(`fields.${emailError}`)}
        {...register("email")}
      />
    </AuthScreen>
  );
}
