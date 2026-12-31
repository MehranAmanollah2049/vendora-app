"use client";

import {
  Cancel01Icon,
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

import { AnimatedNumber } from "./animated-number";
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

const PHOTO_TYPES = /^image\/(png|webp)$/;
const MAX_PHOTOS = 10;
/** A checkerboard, so the seller sees the transparency (PRD §14.8). */
const CHECKERS =
  "bg-[conic-gradient(var(--color-muted)_25%,transparent_0_50%,var(--color-muted)_0_75%,transparent_0)] bg-[length:16px_16px]";

/**
 * Product photos (PRD §14.6, §14.8): the same drop zone taking many PNG or
 * WebP files, each uploaded at once (the server checks the transparency),
 * then a checkerboard grid of the photos; the first is the cover. Hidden
 * once there are 10.
 */
export function ProductPhotos({
  value,
  onAdd,
  onChange,
  upload,
  errorOf,
  label,
  invalid,
}: {
  value: string[];
  /** One more photo, uploaded. */
  onAdd: (url: string) => void;
  /** Reordered or removed. */
  onChange: (urls: string[]) => void;
  /** Sends the file, telling its progress (0 to 1); its URL. */
  upload: (
    file: File,
    onProgress: (progress: number) => void,
  ) => Promise<string>;
  /** What to tell about a failed upload. */
  errorOf: (error: unknown) => string;
  label: string;
  invalid?: boolean;
}) {
  const t = useT("upload");
  const locale = useLocale() as Locale;
  const errorId = useId();
  const [errors, setErrors] = useState<string[]>([]);
  const [sending, setSending] = useState<
    { id: string; url: string; progress: number }[]
  >([]);
  const [dragging, setDragging] = useState(false);
  const room = MAX_PHOTOS - value.length - sending.length;

  const take = (files: File[]) => {
    setDragging(false);
    const problems: string[] = [];
    const picked = files.filter((file) => {
      const problem = !PHOTO_TYPES.test(file.type)
        ? t("photoType", { name: file.name })
        : file.size > MAX_BYTES
          ? t("tooBig", {
              name: file.name,
              size: formatNumber(file.size / 1024 / 1024, locale, {
                style: "unit",
                unit: "megabyte",
                maximumFractionDigits: 1,
              }),
            })
          : undefined;
      if (problem) problems.push(problem);
      return !problem;
    });
    setErrors(problems);
    for (const file of picked.slice(0, Math.max(0, room))) {
      const job = {
        id: crypto.randomUUID(),
        url: URL.createObjectURL(file),
        progress: 0,
      };
      setSending((all) => [...all, job]);
      upload(file, (progress) =>
        setSending((all) =>
          all.map((j) => (j.id === job.id ? { ...j, progress } : j)),
        ),
      )
        .then(onAdd)
        .catch((error: unknown) =>
          setErrors((all) => [...all, `${file.name}: ${errorOf(error)}`]),
        )
        .finally(() => {
          URL.revokeObjectURL(job.url);
          setSending((all) => all.filter((j) => j.id !== job.id));
        });
    }
  };

  const tile =
    "border-border relative grid aspect-square min-w-0 place-items-center overflow-hidden rounded-xl border";
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {room > 0 && (
        <label
          aria-label={label}
          onDragOver={(event: DragEvent) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event: DragEvent) => {
            event.preventDefault();
            take([...event.dataTransfer.files]);
          }}
          className={cn(
            "hover:border-faint hover:bg-muted focus-within:ring-foreground bg-muted/50 relative flex min-h-36 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-[1.5px] border-dashed p-5 text-center transition-colors duration-200 focus-within:ring-2 focus-within:ring-offset-2",
            dragging ? "border-foreground bg-muted" : "border-badge-border",
            (invalid || errors.length > 0) && "border-brand",
          )}
        >
          <span className="bg-background text-foreground/80 mb-1.5 grid size-10 place-items-center rounded-xl shadow-[inset_0_0_0_1px_var(--color-border)]">
            <Icon icon={dragging ? Image01Icon : ImageUpload01Icon} />
          </span>
          <span className="text-sm font-semibold">{t("dropPhotos")}</span>
          <span className="text-muted-foreground text-[13px]">
            {t("photoRules")}
          </span>
          <input
            type="file"
            accept="image/png,image/webp"
            multiple
            onChange={(event: ChangeEvent<HTMLInputElement>) => {
              take([...(event.target.files ?? [])]);
              event.target.value = "";
            }}
            aria-describedby={errorId}
            className="sr-only"
          />
        </label>
      )}
      <FieldError id={errorId} message={errors.join(" ") || undefined} />
      <p className="text-muted-foreground text-[13px]">
        {t("photoCount", { count: value.length, max: MAX_PHOTOS })}
      </p>
      {(value.length > 0 || sending.length > 0) && (
        <ul className="grid grid-cols-3 gap-2 md:grid-cols-6 md:gap-3">
          {value.map((url, i) => (
            <li key={url} className={cn(tile, CHECKERS)}>
              {/* eslint-disable-next-line @next/next/no-img-element -- an upload preview */}
              <img
                src={url}
                alt={t("photo", { n: i + 1 })}
                className="size-full object-contain p-2"
              />
              {i === 0 ? (
                <span className="bg-primary text-primary-foreground pill-center absolute start-2 bottom-2 h-5 rounded-md px-1.5 text-[11px] font-semibold">
                  {t("cover")}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    onChange([url, ...value.filter((u) => u !== url)])
                  }
                  className="bg-background/90 hover:bg-background pill-center focus-visible:ring-ring absolute start-2 bottom-2 h-6 overflow-hidden rounded-md px-2 text-[11px] font-semibold shadow-[inset_0_0_0_1px_var(--color-border)] transition-colors duration-200 outline-none focus-visible:ring-2"
                >
                  <Ripple />
                  {t("makeCover")}
                </button>
              )}
              <button
                type="button"
                aria-label={t("removePhoto", { n: i + 1 })}
                onClick={() => onChange(value.filter((u) => u !== url))}
                className="bg-background/90 hover:bg-background focus-visible:ring-ring absolute end-1.5 top-1.5 grid size-7 place-items-center overflow-hidden rounded-lg shadow-[inset_0_0_0_1px_var(--color-border)] transition-colors duration-200 outline-none focus-visible:ring-2"
              >
                <Ripple />
                <Icon icon={Cancel01Icon} size={14} />
              </button>
            </li>
          ))}
          {sending.map((job) => (
            <li key={job.id} className={cn(tile, CHECKERS)} aria-busy>
              {/* eslint-disable-next-line @next/next/no-img-element -- a blob: preview */}
              <img
                src={job.url}
                alt=""
                className="size-full object-contain p-2"
              />
              <UploadPercent progress={job.progress} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * A color's own photo (PRD §4.1.1): one transparent PNG or WebP beside the
 * color's swatch and name, uploaded at once. Color is the one variant axis
 * that changes the look, so each color a product sells in shows its own.
 */
export function ColorPhoto({
  name,
  hex,
  value,
  onChange,
  upload,
  errorOf,
  invalid,
}: {
  name: string;
  hex: string | null;
  value: string | null;
  onChange: (url: string) => void;
  /** Sends the file, telling its progress (0 to 1); its URL. */
  upload: (
    file: File,
    onProgress: (progress: number) => void,
  ) => Promise<string>;
  errorOf: (error: unknown) => string;
  invalid?: boolean;
}) {
  const t = useT("upload");
  const errorId = useId();
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);

  const take = (file: File | undefined) => {
    if (!file) return;
    if (!PHOTO_TYPES.test(file.type) || file.size > MAX_BYTES) {
      setError(
        PHOTO_TYPES.test(file.type)
          ? t("tooBig", {
              name: file.name,
              size: `${(file.size / 1024 / 1024).toFixed(1)} MB`,
            })
          : t("photoType", { name: file.name }),
      );
      return;
    }
    setError(undefined);
    const preview = URL.createObjectURL(file);
    setSending(preview);
    setProgress(0);
    upload(file, setProgress)
      .then(onChange)
      .catch((e: unknown) => setError(errorOf(e)))
      .finally(() => {
        URL.revokeObjectURL(preview);
        setSending(null);
      });
  };
  const shown = sending ?? value;
  return (
    <div className="flex min-w-0 flex-col">
      <div
        className={cn(
          "border-border flex min-w-0 items-center gap-3.5 rounded-xl border p-3",
          (invalid || error) && !value && "border-brand",
        )}
      >
        <span
          className={cn(
            "border-border text-faint relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-[10px] border",
            CHECKERS,
          )}
        >
          {shown ? (
            // eslint-disable-next-line @next/next/no-img-element -- an upload
            <img src={shown} alt="" className="size-full object-contain p-1" />
          ) : (
            <Icon icon={Image01Icon} size={20} />
          )}
          {sending && <UploadPercent progress={progress} small />}
        </span>
        <span className="flex min-w-0 flex-1 items-center gap-2">
          {hex && (
            <span
              className="size-4 shrink-0 rounded-full shadow-[inset_0_0_0_1px_rgb(0_0_0/0.12)]"
              style={{ background: hex }}
            />
          )}
          <span className="truncate text-sm font-semibold">{name}</span>
        </span>
        <label className={BUTTON}>
          <Ripple />
          <Icon icon={value ? RefreshIcon : ImageUpload01Icon} size={16} />
          <span className="max-md:sr-only">
            {value ? t("replace") : t("addPhoto")}
          </span>
          <input
            type="file"
            accept="image/png,image/webp"
            aria-label={t("colorPhoto", { name })}
            aria-describedby={errorId}
            disabled={Boolean(sending)}
            onChange={(event: ChangeEvent<HTMLInputElement>) => {
              take(event.target.files?.[0]);
              event.target.value = "";
            }}
            className="sr-only"
          />
        </label>
      </div>
      <FieldError id={errorId} message={error} />
    </div>
  );
}

/** How much of a photo has arrived, over its preview: "42%", rolling. It
 * stays at 100% while the server checks the file. */
function UploadPercent({
  progress,
  small,
}: {
  progress: number;
  small?: boolean;
}) {
  return (
    <span
      className={cn(
        "bg-background/70 absolute inset-0 grid place-items-center font-semibold",
        small ? "text-xs" : "text-sm",
      )}
    >
      <AnimatedNumber
        value={Math.round(progress * 100)}
        options={{ style: "unit", unit: "percent" }}
      />
    </span>
  );
}
