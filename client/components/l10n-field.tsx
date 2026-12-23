"use client";

import { Tick02Icon, TranslateIcon } from "@hugeicons/core-free-icons";
import { useState } from "react";

import { routing, type Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Input } from "~/ui/input";
import { Ripple } from "~/ui/ripple";
import { Textarea } from "~/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "~/ui/tooltip";

import { FieldError } from "./field-error";
import { LANGUAGES } from "./language-button";
import { Swap } from "./swap";

/** A localized text (`L10n`): English always, the rest once translated. */
export type L10nValue = Partial<Record<Locale, string>> & { en: string };

export type L10nFieldDef = {
  key: string;
  label: string;
  multiline?: boolean;
  maxLength: number;
  placeholder?: string;
  /** Typed in English on another step; only its translations show here. */
  enElsewhere?: boolean;
  /** The English field's error. */
  error?: string;
  /** Under the English field, e.g. its length. */
  hint?: string;
};

/**
 * Localized fields (PRD §4.20, `l10n-field`): the English fields first, and
 * "Translate all", which fills the other languages in one go; their tabs
 * open once they have text, for review and edits before saving.
 * `onTranslate` asks the server and fills them; it answers whether it did.
 */
export function L10nFields({
  fields,
  value,
  onChange,
  onTranslate,
}: {
  fields: L10nFieldDef[];
  value: Record<string, L10nValue>;
  onChange: (key: string, locale: Locale, text: string) => void;
  onTranslate: () => Promise<boolean>;
}) {
  const t = useT("l10n");
  const [tab, setTab] = useState<Locale>("en");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const hasEnglish = fields.every((f) => value[f.key]?.en.trim());
  const filled = (l: Locale) => fields.some((f) => value[f.key]?.[l]?.trim());

  const translate = async () => {
    if (busy || !hasEnglish) return;
    setBusy(true);
    const ok = await onTranslate();
    setBusy(false);
    setDone(ok);
  };

  const shown = tab === "en" ? fields.filter((f) => !f.enElsewhere) : fields;
  const translateButton = (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      loading={busy}
      aria-disabled={!hasEnglish || undefined}
      icon={<Icon icon={TranslateIcon} size={16} />}
      onClick={() => void translate()}
    >
      {t("translateAll")}
    </Button>
  );

  return (
    <div className="flex flex-col gap-[18px]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label={t("language")}
          className="flex gap-1 max-md:w-full"
        >
          {routing.locales.map((l) => {
            const off = l !== "en" && !filled(l);
            const button = (
              <button
                key={l}
                type="button"
                role="tab"
                aria-selected={tab === l}
                aria-disabled={off || undefined}
                onClick={() => !off && setTab(l)}
                lang={l}
                className={cn(
                  "relative h-10 overflow-hidden rounded-lg px-3 text-sm font-medium transition-colors duration-200 max-md:flex-1",
                  "focus-visible:ring-ring outline-none focus-visible:ring-2",
                  tab === l
                    ? "bg-muted text-foreground"
                    : off
                      ? "text-faint cursor-not-allowed"
                      : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                )}
              >
                {!off && <Ripple />}
                {LANGUAGES[l].name}
              </button>
            );
            return off ? (
              <Tooltip key={l}>
                <TooltipTrigger render={button} />
                <TooltipContent>{t("translateFirst")}</TooltipContent>
              </Tooltip>
            ) : (
              button
            );
          })}
        </div>
        <Swap id={done ? "done" : "idle"}>
          {done ? (
            <span
              role="status"
              className="text-ok flex h-9 items-center gap-1.5 text-[13px] font-medium"
            >
              <Icon icon={Tick02Icon} size={16} />
              {t("translated")}
            </span>
          ) : hasEnglish ? (
            translateButton
          ) : (
            <Tooltip>
              <TooltipTrigger render={translateButton} />
              <TooltipContent>{t("englishFirst")}</TooltipContent>
            </Tooltip>
          )}
        </Swap>
      </div>

      <Swap id={tab} className="flex flex-col gap-[18px]">
        {shown.map((f) => {
          const id = `l10n-${f.key}-${tab}`;
          const text = value[f.key]?.[tab] ?? "";
          const error = tab === "en" ? f.error : undefined;
          const props = {
            id,
            value: text,
            maxLength: f.maxLength,
            placeholder: tab === "en" ? f.placeholder : undefined,
            dir: tab === "en" ? "ltr" : "rtl",
            lang: tab,
            "aria-invalid": !!error,
            "aria-describedby": error ? `${id}-error` : undefined,
            onChange: (e: { target: { value: string } }) =>
              onChange(f.key, tab, e.target.value),
          } as const;
          return (
            <div key={f.key} className="flex min-w-0 flex-col gap-1.5">
              <label htmlFor={id} className="text-sm font-semibold">
                {f.label}
              </label>
              {f.multiline ? (
                <Textarea {...props} className="min-h-32" />
              ) : (
                <Input {...props} />
              )}
              {tab === "en" && f.hint && !error && (
                <span className="text-faint text-end text-xs">{f.hint}</span>
              )}
              <FieldError id={`${id}-error`} message={error} />
            </div>
          );
        })}
      </Swap>
    </div>
  );
}
