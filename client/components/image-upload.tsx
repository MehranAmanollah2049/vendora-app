"use client";

import {
  Delete02Icon,
  Image01Icon,
  ImageUpload01Icon,
  RefreshIcon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import { useId, useState, type ChangeEvent, type DragEvent } from "react";

import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatNumber } from "~/lib/numbers";
import { cn } from "~/lib/utils";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";

import { FieldError } from "./field-error";
import { Swap } from "./swap";

/** The server's limit too (PRD §6). */
const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = /^image\/(jpeg|png|webp)$/;
const ACCEPT = "image/jpeg,image/png,image/webp";

/** What the field shows: a picked file (not uploaded yet) or a stored image. */
export type ImageValue = { url: string; file?: File };

const BUTTON =
  "border-border hover:bg-muted focus-within:ring-ring relative inline-flex h-[38px] shrink-0 cursor-pointer items-center gap-1.5 overflow-hidden rounded-[10px] border px-3 text-[13px] font-semibold transition-colors duration-200 focus-within:ring-2 max-md:w-10 max-md:justify-center max-md:px-0";

/**
 * The one image field (PRD §14.6, `ImageUpload`): a dashed drop zone, then a
 * file row with the thumbnail, name, size and Replace / Remove. JPEG, PNG or
 * WebP up to 5 MB, checked on pick (and again on the server). It only picks:
 * the form uploads on save.
 */
export function ImageUpload({
  value,
  onChange,
  label,
  round = false,
}: {
  value: ImageValue | null;
  onChange: (value: ImageValue | null) => void;
  /** The field's accessible name. */
  label: string;
  /** A round thumbnail (profile photos). */
  round?: boolean;
}) {
  const t = useT("upload");
  const locale = useLocale() as Locale;
  const errorId = useId();
  const [error, setError] = useState<string>();
  const [dragging, setDragging] = useState(false);

  const size = (bytes: number) =>
    bytes >= 1024 * 1024
      ? formatNumber(bytes / 1024 / 1024, locale, {
          style: "unit",
          unit: "megabyte",
          maximumFractionDigits: 1,
        })
      : formatNumber(Math.max(1, Math.round(bytes / 1024)), locale, {
          style: "unit",
          unit: "kilobyte",
        });

  const take = (file: File | undefined) => {
    setDragging(false);
    if (!file) return;
    const problem = !TYPES.test(file.type)
      ? t("badType")
      : file.size > MAX_BYTES
        ? t("tooBig", { name: file.name, size: size(file.size) })
        : undefined;
    setError(problem);
    if (problem) return;
    if (value?.file) URL.revokeObjectURL(value.url);
    onChange({ url: URL.createObjectURL(file), file });
  };
  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    take(event.target.files?.[0]);
    // The same file again is a new pick.
    event.target.value = "";
  };
  const input = (
    <input
      type="file"
      accept={ACCEPT}
      onChange={pick}
      aria-describedby={errorId}
      className="sr-only"
    />
  );

  return (
    <div className="flex min-w-0 flex-col">
      <Swap id={value ? "file" : "empty"}>
        {value ? (
          <div className="border-border flex min-w-0 items-center gap-3.5 rounded-xl border p-3">
            <span
              className={cn(
                "bg-muted text-faint grid size-14 shrink-0 place-items-center overflow-hidden shadow-[inset_0_0_0_1px_var(--color-border)]",
                round ? "rounded-full" : "rounded-[10px]",
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- a blob: preview */}
              <img src={value.url} alt="" className="size-full object-cover" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate text-sm font-semibold">
                {value.file?.name ?? label}
              </span>
              <span className="text-muted-foreground truncate text-[13px]">
                {value.file
                  ? t("pending", { size: size(value.file.size) })
                  : t("saved")}
              </span>
            </span>
            <label className={BUTTON}>
              <Ripple />
              <Icon icon={RefreshIcon} size={16} />
              <span className="max-md:sr-only">{t("replace")}</span>
              {input}
            </label>
            <button
              type="button"
              className={BUTTON}
              onClick={() => {
                if (value.file) URL.revokeObjectURL(value.url);
                setError(undefined);
                onChange(null);
              }}
            >
              <Ripple />
              <Icon icon={Delete02Icon} size={16} />
              <span className="max-md:sr-only">{t("remove")}</span>
            </button>
          </div>
        ) : (
          <label
            aria-label={label}
            onDragOver={(event: DragEvent) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event: DragEvent) => {
              event.preventDefault();
              take(event.dataTransfer.files[0]);
            }}
            className={cn(
              "hover:border-faint hover:bg-muted focus-within:ring-foreground bg-muted/50 relative flex min-h-32 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-[1.5px] border-dashed p-5 text-center transition-colors duration-200 focus-within:ring-2 focus-within:ring-offset-2",
              dragging ? "border-foreground bg-muted" : "border-badge-border",
              error && "border-brand",
            )}
          >
            <span className="bg-background text-foreground/80 mb-1.5 grid size-10 place-items-center rounded-xl shadow-[inset_0_0_0_1px_var(--color-border)]">
              <Icon icon={dragging ? Image01Icon : ImageUpload01Icon} />
            </span>
            <span className="text-sm font-semibold">{t("drop")}</span>
            <span className="text-muted-foreground text-[13px]">
              {t("rules")}
            </span>
            {input}
          </label>
        )}
      </Swap>
      <FieldError id={errorId} message={error} />
    </div>
  );
}
