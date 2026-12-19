"use client";

import {
  AlertCircleIcon,
  ViewIcon,
  ViewOffSlashIcon,
} from "@hugeicons/core-free-icons";
import { useId, useState, type ComponentProps, type ReactNode } from "react";

import { Collapse } from "~/components/collapse";
import { useT } from "~/i18n/use-t";
import { Icon, type IconSvgElement } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";

/** A red message with its alert icon; opens and closes smoothly. */
export function FieldError({ id, message }: { id: string; message?: string }) {
  return (
    <Collapse show={!!message}>
      <p
        id={id}
        role="alert"
        className="text-link flex items-center gap-1.5 pt-1.5 text-[13px]"
      >
        <Icon icon={AlertCircleIcon} size={14} />
        {message}
      </p>
    </Collapse>
  );
}

/** The 48px auth input (PRD §12.9): label, leading icon, red focus and error
 * ring, and a show/hide eye on passwords. */
export function AuthField({
  label,
  labelEnd,
  icon,
  error,
  meter,
  hint,
  type = "text",
  ...props
}: {
  label: string;
  /** At the end of the label row, e.g. "Forgot password?". */
  labelEnd?: ReactNode;
  icon: IconSvgElement;
  error?: string;
  /** Right under the input, above the error. */
  meter?: ReactNode;
  /** A help line under everything. */
  hint?: string;
} & ComponentProps<"input">) {
  const t = useT("auth.fields");
  const id = useId();
  const [shown, setShown] = useState(false);
  const password = type === "password";

  return (
    <div className="flex flex-col">
      <div className="flex items-center justify-between pb-1.5 text-[13px] font-medium">
        <label htmlFor={id}>{label}</label>
        {labelEnd}
      </div>
      <div className="border-badge-border bg-background text-faint hover:border-faint/50 focus-within:border-brand! focus-within:ring-brand/12 focus-within:text-foreground has-aria-invalid:border-link has-aria-invalid:ring-link/10 flex h-12 items-center gap-2.5 rounded-lg border ps-3.5 pe-1.5 transition-[border-color,box-shadow,color] duration-200 focus-within:ring-3 has-aria-invalid:ring-3">
        <Icon icon={icon} size={18} />
        <input
          id={id}
          type={password && shown ? "text" : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={
            [error && `${id}-error`, hint && `${id}-hint`]
              .filter(Boolean)
              .join(" ") || undefined
          }
          className="text-foreground placeholder:text-faint h-full min-w-0 flex-1 bg-transparent text-base outline-none lg:text-[15px]"
          {...props}
        />
        {password && (
          <button
            type="button"
            aria-label={t(shown ? "hidePassword" : "showPassword")}
            aria-pressed={shown}
            onClick={() => setShown(!shown)}
            className="text-muted-foreground hover:bg-muted focus-visible:ring-ring relative grid size-9 shrink-0 place-items-center rounded-md transition-colors duration-200 outline-none focus-visible:ring-2"
          >
            <Ripple />
            <Icon icon={shown ? ViewOffSlashIcon : ViewIcon} size={18} />
          </button>
        )}
      </div>
      {meter}
      <FieldError id={`${id}-error`} message={error} />
      {hint && (
        <p
          id={`${id}-hint`}
          className="text-muted-foreground pt-1.5 text-[13px] leading-[1.45]"
        >
          {hint}
        </p>
      )}
    </div>
  );
}
