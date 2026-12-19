"use client";

import { SquareLock02Icon } from "@hugeicons/core-free-icons";
import type { ComponentProps } from "react";

import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { passwordStrength } from "~/modules/auth/schemas";

import { AuthField } from "./auth-field";

/** Bar and word color per strength; index 0 is an empty password. */
const LEVELS = [
  { bar: "", text: "" },
  { bar: "bg-brand", text: "text-link" },
  { bar: "bg-fair", text: "text-fair-text" },
  { bar: "bg-good", text: "text-like" },
  { bar: "bg-like", text: "text-like" },
] as const;

/** A password being chosen (PRD §12.9): the strength word on the label row,
 * 4 bars under the input, and the rules. */
export function NewPasswordField({
  value,
  ...props
}: {
  /** What is typed so far, for the strength. */
  value: string;
} & Omit<
  ComponentProps<typeof AuthField>,
  "type" | "icon" | "labelEnd" | "meter" | "hint" | "value"
>) {
  const t = useT("auth.fields");
  const strength = passwordStrength(value);
  const level = LEVELS[strength]!;
  return (
    <AuthField
      type="password"
      icon={SquareLock02Icon}
      autoComplete="new-password"
      placeholder={t("newPasswordHint")}
      hint={t("passwordRules")}
      labelEnd={
        <span
          aria-live="polite"
          className={cn(
            "font-semibold transition-colors duration-300",
            level.text,
          )}
        >
          {strength > 0 && (
            <span key={strength} className="animate-in fade-in duration-300">
              {t(`strength.${strength}`)}
            </span>
          )}
        </span>
      }
      meter={
        <span aria-hidden className="mt-2 grid grid-cols-4 gap-1.5">
          {[1, 2, 3, 4].map((n) => (
            <span
              key={n}
              className={cn(
                "bg-border h-1 rounded-sm transition-colors duration-300",
                n <= strength && level.bar,
              )}
            />
          ))}
        </span>
      }
      {...props}
    />
  );
}
