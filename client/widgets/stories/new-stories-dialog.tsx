"use client";

import {
  Alert02Icon,
  Add01Icon,
  Cancel01Icon,
  CloudUploadIcon,
  ShoppingBag01Icon,
} from "@hugeicons/core-free-icons";
import { useQuery } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import Image from "next/image";
import { useRef, useState, type CSSProperties } from "react";
import { toast } from "sonner";

import { AnimatedNumber } from "~/components/animated-number";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { api } from "~/lib/api-client";
import { formatMoney } from "~/lib/money";
import { formatNumber } from "~/lib/numbers";
import { cn } from "~/lib/utils";
import { useErrorText } from "~/modules/auth/use-error-text";
import type { ProductCardData } from "~/modules/products/types";
import "~/modules/stories/stories.css";
import {
  deleteStory,
  postStories,
  useOwnStories,
  useRefreshStories,
} from "~/modules/stories/queries";
import type { Story } from "~/modules/stories/types";
import {
  MAX_FILES,
  MAX_VIDEO_MS,
  problemOf,
  uploadStory,
  videoLength,
  type FileProblem,
} from "~/modules/stories/upload";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { TOAST_MS } from "~/ui/sonner";

type Item = {
  id: string;
  name: string;
  kind: Story["kind"];
  preview: string;
  file: File;
  status: "up" | "done" | "failed" | "bad";
  progress: number;
  problem?: FileProblem;
  url?: string;
  /** The video's 480p copy, when the browser made one. */
  urlLow?: string;
  durationMs?: number;
  caption: string;
  products: ProductCardData[];
};

const ACCEPT = "image/jpeg,image/png,image/webp,video/mp4,video/quicktime";

/**
 * "New stories" (PRD §4.26, boards `StoryAdd`, `StoryAddUploading`): a
 * dialog on desktop, a full-screen flow on phones. Each file uploads at once;
 * Share is on once nothing is uploading, and failed files are left out.
 */
export function NewStoriesDialog({
  open,
  onOpenChange,
  onPosting,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The own ring shows the posting. */
  onPosting: (posting: boolean) => void;
}) {
  const t = useT("stories.new");
  const errorText = useErrorText();
  const refresh = useRefreshStories();
  const [items, setItems] = useState<Item[]>([]);
  const [sel, setSel] = useState(0);
  const [over, setOver] = useState(false);
  const [sharing, setSharing] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const current = items[Math.min(sel, items.length - 1)];

  const patch = (id: string, change: Partial<Item>) =>
    setItems((list) =>
      list.map((x) => (x.id === id ? { ...x, ...change } : x)),
    );

  const upload = (item: Item) => {
    patch(item.id, { status: "up", progress: 0 });
    void uploadStory(item.file, (p) => patch(item.id, { progress: p })).then(
      ({ media, mediaLow }) =>
        patch(item.id, {
          status: "done",
          progress: 1,
          url: media,
          urlLow: mediaLow,
        }),
      () => patch(item.id, { status: "failed" }),
    );
  };

  const add = (files: FileList | null) => {
    const room = MAX_FILES - items.length;
    const picked = Array.from(files ?? []).slice(0, Math.max(0, room));
    const added = picked.map((file): Item => {
      const problem = problemOf(file) ?? undefined;
      return {
        id: crypto.randomUUID(),
        name: file.name,
        kind: file.type.startsWith("video/") ? "video" : "image",
        preview: problem ? "" : URL.createObjectURL(file),
        file,
        status: problem ? "bad" : "up",
        progress: 0,
        problem,
        caption: "",
        products: [],
      };
    });
    setItems((list) => [...list, ...added]);
    for (const item of added) {
      if (item.status === "bad") continue;
      if (item.kind === "image") {
        upload(item);
        continue;
      }
      // The length is checked before anything is sent.
      void videoLength(item.preview).then(
        (ms) =>
          ms > MAX_VIDEO_MS
            ? patch(item.id, { status: "bad", problem: "length" })
            : (patch(item.id, { durationMs: Math.min(30_000, ms) }),
              upload({ ...item, durationMs: ms })),
        () => patch(item.id, { status: "bad", problem: "type" }),
      );
    }
  };

  const remove = (id: string) => {
    const item = items.find((x) => x.id === id);
    if (item?.preview) URL.revokeObjectURL(item.preview);
    setItems((list) => list.filter((x) => x.id !== id));
    setSel((s) => Math.max(0, s - 1));
  };

  const reset = () => {
    items.forEach((x) => x.preview && URL.revokeObjectURL(x.preview));
    setItems([]);
    setSel(0);
  };

  const uploading = items.filter((x) => x.status === "up").length;
  const ready = items.filter((x) => x.status === "done");
  const left = items.length - ready.length - uploading;

  const share = () => {
    if (!ready.length || uploading || sharing) return;
    setSharing(true);
    onPosting(true);
    void postStories(
      ready.map((x) => ({
        media: x.url!,
        ...(x.urlLow && { mediaLow: x.urlLow }),
        kind: x.kind,
        ...(x.kind === "video" && { durationMs: x.durationMs }),
        ...(x.caption.trim() && { caption: x.caption.trim() }),
        ...(x.products.length && { productIds: x.products.map((p) => p.id) }),
      })),
    )
      .then(
        (made) => {
          onOpenChange(false);
          reset();
          void refresh();
          toast.success(t("shared", { count: made.length }), {
            duration: TOAST_MS.undo,
            className: "toast-undo",
            action: {
              label: t("undo"),
              onClick: () =>
                void Promise.all(made.map((s) => deleteStory(s.id))).then(
                  refresh,
                  (e: Error) =>
                    toast.error(errorText(e), { duration: TOAST_MS.error }),
                ),
            },
          });
        },
        (e: Error) => toast.error(errorText(e), { duration: TOAST_MS.error }),
      )
      .finally(() => {
        setSharing(false);
        onPosting(false);
      });
  };

  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} full>
      {/* The 2FA dialogs' size, one column (owner, 2026-12-29). */}
      <ResponsiveDialogContent className="sm:max-w-[400px]">
        <ResponsiveDialogHeader title={t("title")} />
        {!current ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              add(e.dataTransfer.files);
            }}
            className={cn(
              "border-rail m-4 flex flex-1 flex-col items-center justify-center gap-2 rounded-2xl border-[1.5px] border-dashed px-5 py-8 text-center transition-colors md:m-5",
              over && "border-brand bg-brand-soft/40",
            )}
          >
            <span className="bg-muted mb-1 grid size-12 place-items-center rounded-[14px]">
              <Icon icon={CloudUploadIcon} size={24} />
            </span>
            <b className="text-[15px] font-semibold max-md:hidden">
              {t("drop")}
            </b>
            <b className="text-[15px] font-semibold md:hidden">{t("pick")}</b>
            <p className="text-muted-foreground m-0 mb-2 max-w-[300px] text-sm leading-normal">
              {t("rules")} {t("fit")}
            </p>
            <Button onClick={() => picker.current?.click()}>
              {t("choose")}
            </Button>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
            <div className="flex flex-col items-center gap-2.5 px-4 pt-4 pb-1">
              <Preview item={current} />
              <span className="text-muted-foreground max-w-full truncate text-xs">
                {current.name}
              </span>
              {/* For the ones still to add (owner, 2026-12-30). */}
              <span className="text-muted-foreground text-center text-xs">
                {t("fit")}
              </span>
            </div>
            <FileForm
              key={current.id}
              item={current}
              onChange={(change) => patch(current.id, change)}
              onRetry={() => upload(current)}
            />
          </div>
        )}
        {items.length > 0 && (
          <div
            role="list"
            aria-label={t("files")}
            className="flex shrink-0 [scrollbar-width:none] items-center gap-2.5 overflow-x-auto border-t px-4 py-3 md:px-5"
          >
            {items.map((x, i) => (
              <Thumb
                key={x.id}
                item={x}
                on={x.id === current?.id}
                onPick={() => setSel(i)}
                onRemove={() => remove(x.id)}
              />
            ))}
            {items.length < MAX_FILES && (
              <button
                type="button"
                aria-label={t("addMore")}
                onClick={() => picker.current?.click()}
                className="border-rail text-muted-foreground hover:border-foreground hover:text-foreground mt-1.5 grid h-[100px] w-14 shrink-0 cursor-pointer place-items-center rounded-[10px] border-[1.5px] border-dashed transition-colors"
              >
                <Icon icon={Add01Icon} />
              </button>
            )}
          </div>
        )}
        <input
          ref={picker}
          type="file"
          multiple
          accept={ACCEPT}
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => {
            add(e.target.files);
            e.target.value = "";
          }}
        />
        {items.length > 0 && (
          <ResponsiveDialogFooter
            note={
              uploading
                ? t("noteUploading", { count: uploading })
                : left
                  ? t("noteLeft", { count: left })
                  : t("noteExpire")
            }
          >
            <Button
              disabled={!ready.length || uploading > 0}
              loading={sharing}
              onClick={share}
            >
              {uploading ? t("uploading") : t("share", { count: ready.length })}
            </Button>
          </ResponsiveDialogFooter>
        )}
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

/** The 9:16 preview, with the caption and the Shop pill as they will show. */
function Preview({ item }: { item: Item }) {
  const t = useT("stories");
  const locale = useLocale() as Locale;
  const first = item.products[0];
  return (
    <div className="[container-type:inline-size] relative aspect-[9/16] h-[240px] shrink-0 overflow-hidden rounded-xl bg-[#2a2d33] text-white">
      {item.preview &&
        (item.kind === "video" ? (
          <video
            className="sv-media"
            src={item.preview}
            muted
            autoPlay
            loop
            playsInline
          />
        ) : (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- a local preview */}
            <img className="sv-media" src={item.preview} alt="" />
          </>
        ))}
      <span className="sv-scrim" data-at="bottom" style={{ height: 140 }} />
      {item.caption && (
        // No Shop under it: low, as in the viewer (.sv-caption[data-low]).
        <p
          className={cn(
            "absolute inset-x-3 m-0 text-start text-xs leading-snug [overflow-wrap:anywhere] [text-shadow:0_1px_3px_rgb(0_0_0/0.4)]",
            first ? "bottom-14" : "bottom-5",
          )}
        >
          {item.caption}
        </p>
      )}
      {first && (
        <span className="text-foreground absolute bottom-3.5 left-1/2 inline-flex h-[30px] -translate-x-1/2 items-center gap-1.5 rounded-full bg-white ps-[9px] pe-3 text-xs font-semibold whitespace-nowrap">
          <Icon icon={ShoppingBag01Icon} size={14} />
          {t("shop")}
          <small className="text-muted-foreground text-xs font-medium">
            {item.products.length === 1
              ? formatMoney(first.price, locale)
              : t("products", { count: item.products.length })}
          </small>
        </span>
      )}
    </div>
  );
}

function FileForm({
  item,
  onChange,
  onRetry,
}: {
  item: Item;
  onChange: (change: Partial<Item>) => void;
  onRetry: () => void;
}) {
  const t = useT("stories.new");
  return (
    <div className="flex flex-col gap-5 px-4 pt-3 pb-4 md:px-5">
      {(item.status === "failed" || item.status === "bad") && (
        <div
          role="alert"
          className="bg-brand-soft text-link flex items-center gap-2 rounded-[10px] px-3 py-2.5 text-sm leading-snug"
        >
          <Icon icon={Alert02Icon} size={18} />
          <span className="flex-1">
            {item.status === "failed"
              ? t("failed")
              : t(`problem.${item.problem!}`)}
          </span>
          {item.status === "failed" && (
            <Button
              variant="ghost"
              size="sm"
              className="text-link"
              onClick={onRetry}
            >
              {t("retry")}
            </Button>
          )}
        </div>
      )}
      <StoryDetails
        caption={item.caption}
        products={item.products}
        onChange={onChange}
      />
    </div>
  );
}

/** A story's caption and tagged products: posting and editing (PRD §4.26). */
export function StoryDetails({
  caption,
  products,
  onChange,
}: {
  caption: string;
  products: ProductCardData[];
  onChange: (change: {
    caption?: string;
    products?: ProductCardData[];
  }) => void;
}) {
  const t = useT("stories.new");
  const locale = useLocale() as Locale;
  const slug = useOwnStories().data?.store.slug;
  const [q, setQ] = useState("");
  const search = useQuery({
    queryKey: ["stories", "tag-search", locale, slug, q],
    queryFn: ({ signal }) =>
      api.get<ProductCardData[]>(
        `/stores/${slug}/products?${new URLSearchParams({ q })}`,
        { signal },
      ),
    enabled: !!slug,
    staleTime: 60_000,
  });
  const chosen = products;
  // Ticking keeps the order (owner, 2026-12-29): the search's order, with
  // ticked products another search found on top.
  const found = search.data ?? [];
  const shown = [
    ...chosen.filter((c) => !found.some((p) => p.id === c.id)),
    ...found,
  ].slice(0, 12);
  const toggle = (p: ProductCardData) =>
    onChange({
      products: chosen.some((c) => c.id === p.id)
        ? chosen.filter((c) => c.id !== p.id)
        : [...chosen, p],
    });
  return (
    <>
      <label className="flex flex-col gap-2">
        <span className="flex items-baseline justify-between gap-2 text-sm font-semibold">
          {t("caption")}
          <small className="text-faint text-xs font-medium tabular-nums">
            {formatNumber(caption.length, locale)}/{formatNumber(200, locale)}
          </small>
        </span>
        <textarea
          maxLength={200}
          placeholder={t("captionPlaceholder")}
          value={caption}
          onChange={(e) => onChange({ caption: e.target.value })}
          className="bg-input focus:border-foreground/15 focus:bg-background min-h-21 w-full resize-y rounded-[10px] border border-transparent px-3.5 py-3 text-sm leading-normal transition-colors outline-none"
        />
      </label>
      <div className="flex flex-col">
        <span className="mb-2 flex items-baseline justify-between gap-2 text-sm font-semibold">
          <span>
            {t("products")}{" "}
            <span className="text-muted-foreground font-normal">
              · {t("productsHint")}
            </span>
          </span>
          <small className="text-faint text-xs font-medium tabular-nums">
            {formatNumber(chosen.length, locale)}/{formatNumber(5, locale)}
          </small>
        </span>
        <input
          type="search"
          aria-label={t("search")}
          placeholder={t("search")}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="bg-input focus:border-foreground/15 focus:bg-background mb-1 h-11 w-full rounded-[10px] border border-transparent px-3.5 text-sm transition-colors outline-none"
        />
        {shown.map((p) => {
          const on = chosen.some((c) => c.id === p.id);
          const full = !on && chosen.length >= 5;
          return (
            <label
              key={p.id}
              className={cn(
                "border-border flex min-h-14 cursor-pointer items-center gap-3 border-b py-1",
                full && "cursor-default opacity-45",
              )}
            >
              <input
                type="checkbox"
                checked={on}
                disabled={full}
                onChange={() => toggle(p)}
                className="accent-foreground size-5 shrink-0"
              />
              <span className="bg-muted grid size-11 shrink-0 place-items-center overflow-hidden rounded-[10px]">
                {p.image && (
                  <Image
                    src={p.image}
                    alt=""
                    width={44}
                    height={44}
                    className="size-10 object-contain"
                  />
                )}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <b className="line-clamp-2 text-[13px] leading-snug font-medium">
                  {p.title}
                </b>
                <span className="font-price text-sm font-extrabold tabular-nums">
                  {formatMoney(p.price, locale)}
                </span>
              </span>
            </label>
          );
        })}
        {search.data && !shown.length && (
          <p className="text-muted-foreground mt-3 text-sm">
            {t("noMatch", { q })}
          </p>
        )}
      </div>
    </>
  );
}

function Thumb({
  item,
  on,
  onPick,
  onRemove,
}: {
  item: Item;
  on: boolean;
  onPick: () => void;
  onRemove: () => void;
}) {
  const t = useT("stories.new");
  const pct = Math.round(item.progress * 100);
  return (
    <div role="listitem" className="relative shrink-0 pe-1.5 pt-1.5">
      <button
        type="button"
        aria-pressed={on}
        aria-label={t(
          item.status === "up"
            ? "fileUploading"
            : item.status === "done"
              ? "fileDone"
              : "fileFailed",
          { name: item.name, pct },
        )}
        onClick={onPick}
        className={cn(
          "relative h-[100px] w-14 cursor-pointer overflow-hidden rounded-[10px] bg-[#2a2d33] p-0 text-white transition-shadow",
          on && "shadow-[0_0_0_2px_#fff,0_0_0_4px_var(--color-foreground)]",
        )}
      >
        {item.preview &&
          (item.kind === "video" ? (
            <video className="sv-media" src={item.preview} muted />
          ) : (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element -- a local preview */}
              <img className="sv-media" src={item.preview} alt="" />
            </>
          ))}
        {item.status === "up" && (
          <span className="absolute inset-0 grid place-items-center bg-[rgb(15_16_18/0.5)]">
            {/* Glides between the amounts the server confirms; it stays at
             100 while the server finishes the file. */}
            <span
              className="sn-ring grid size-[34px] place-items-center rounded-full"
              style={{ "--up": `${pct}%` } as CSSProperties}
            >
              <span className="grid size-7 place-items-center rounded-full bg-[rgb(15_16_18/0.55)] text-[10px] font-bold">
                <AnimatedNumber value={pct} />
              </span>
            </span>
          </span>
        )}
        {(item.status === "failed" || item.status === "bad") && (
          <span className="absolute inset-0 grid place-items-center bg-[rgb(194_27_52/0.78)]">
            <Icon icon={Alert02Icon} size={18} />
          </span>
        )}
      </button>
      <button
        type="button"
        aria-label={t("remove", { name: item.name })}
        onClick={onRemove}
        className="bg-foreground absolute end-0 top-0 z-1 grid size-[22px] cursor-pointer place-items-center rounded-full border-2 border-white p-0 text-white"
      >
        <Icon icon={Cancel01Icon} size={12} />
      </button>
    </div>
  );
}
