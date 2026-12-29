"use client";

import {
  ArrowDown01Icon,
  ArrowUp01Icon,
  Cancel01Icon,
  PencilEdit02Icon,
} from "@hugeicons/core-free-icons";
import Image from "next/image";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { useHydrated } from "~/hooks/use-hydrated";
import { ImageUpload, type ImageValue } from "~/components/image-upload";
import { LogoMark } from "~/components/logo";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { useErrorText } from "~/modules/auth/use-error-text";
import {
  StoryAvatar,
  StoryRing as Ring,
} from "~/modules/stories/components/story-avatar";
import { StoryFace } from "~/modules/stories/components/story-face";
import { allSeen } from "~/modules/stories/order";
import {
  deleteHighlight,
  updateHighlight,
  useMyStories,
  useOwnStories,
  useRefreshStories,
  useStoreHighlights,
  useStoreStories,
  useStoryFeed,
} from "~/modules/stories/queries";
import type {
  Highlight,
  StoryRing,
  StoryStore as FullStore,
} from "~/modules/stories/types";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Input } from "~/ui/input";
import { TOAST_MS } from "~/ui/sonner";

import { useStoryHost, type HostRing } from "./story-host";

/** What the store pages know of a store (no id). */
type StoryStore = Omit<FullStore, "id">;

/** A store logo that opens its stories: round in a ring while it has live
 * ones, the plain `logo` otherwise. */
function RingedLogo({
  store,
  ring,
  seen,
  size,
  logo,
  onOpen,
}: {
  store: StoryStore;
  ring: StoryRing | undefined;
  seen: string[];
  size: number;
  logo: ReactNode;
  onOpen: () => void;
}) {
  const t = useT("stories");
  const hydrated = useHydrated();
  if (!ring?.stories.length) return logo;
  const done = allSeen(ring, seen);
  return (
    <button
      type="button"
      disabled={!hydrated}
      onClick={onOpen}
      aria-label={t(done ? "ringLabelSeen" : "ringLabel", {
        name: store.name,
        count: ring.stories.length,
      })}
      className="story-item focus-visible:ring-ring shrink-0 cursor-pointer rounded-full border-0 bg-transparent p-0 outline-none [-webkit-tap-highlight-color:transparent] focus-visible:ring-2"
    >
      <Ring state={done ? "seen" : "new"} size={size}>
        <StoryAvatar
          name={store.name}
          image={store.logo}
          isPlatform={store.isPlatform}
          size={size}
        />
      </Ring>
    </button>
  );
}

/** The stores index: each card's logo opens its store's stories, in the
 * order of the home row. */
export function useStoryLogos() {
  const feed = useStoryFeed();
  const { seen } = useMyStories();
  const rings = feed.data ?? [];
  const host = useStoryHost(rings);
  const logoFor = (store: StoryStore, size: number, logo: ReactNode) => (
    <RingedLogo
      store={store}
      ring={rings.find((r) => r.store.slug === store.slug)}
      seen={seen}
      size={size}
      logo={logo}
      onOpen={() => host.open(store.slug)}
    />
  );
  return { logoFor, viewer: host.viewer };
}

/** The store page's logo, at its phone and desktop sizes. */
export function StoreStoryLogo({
  store,
  logo,
}: {
  store: StoryStore;
  /** The plain logo at each size. */
  logo: (size: number) => ReactNode;
}) {
  const { data: ring } = useStoreStories(store.slug);
  const { seen } = useMyStories();
  const host = useStoryHost(ring ? [ring] : []);
  const at = (size: number) => (
    <RingedLogo
      store={store}
      ring={ring}
      seen={seen}
      size={size}
      logo={logo(size)}
      onOpen={() => host.open(store.slug)}
    />
  );
  return (
    <>
      <span className="md:hidden">{at(72)}</span>
      <span className="max-md:hidden">{at(112)}</span>
      {host.viewer}
    </>
  );
}

/** A highlight as a ring of its own: its id is its key in the URL. */
const ringOf = (store: StoryStore, h: Highlight): HostRing => ({
  key: h.id,
  // Highlights never share the home row, so the id is never compared.
  store: { ...store, id: store.slug, name: h.title },
  stories: h.stories,
});

/** The Highlights row on the store page (PRD §4.26): kept stories that stay
 * after the 24 hours. Its seller edits them from here. */
export function HighlightsRow({ store }: { store: StoryStore }) {
  const t = useT("stories");
  const query = useStoreHighlights(store.slug);
  const own = useOwnStories().data?.store.slug === store.slug;
  const highlights = query.data ?? [];
  const rings = highlights.map((h) => ringOf(store, h));
  const host = useStoryHost(rings, "highlight");
  const [editing, setEditing] = useState<Highlight | null>(null);
  if (!highlights.length) return null;
  return (
    <section aria-label={t("highlights")} className="flex flex-col gap-2">
      <ul className="snap-row m-0 flex list-none gap-1 p-0 max-md:-mx-4 max-md:px-4 md:gap-4">
        {highlights.map((h, i) => (
          <HighlightItem
            key={h.id}
            highlight={h}
            onOpen={() => host.open(h.id)}
            onEdit={own ? () => setEditing(h) : undefined}
            ring={rings[i]!}
          />
        ))}
      </ul>
      {host.viewer}
      {own && (
        <EditHighlight highlight={editing} onClose={() => setEditing(null)} />
      )}
    </section>
  );
}

function HighlightItem({
  highlight,
  ring,
  onOpen,
  onEdit,
}: {
  highlight: Highlight;
  ring: HostRing;
  onOpen: () => void;
  onEdit?: () => void;
}) {
  const t = useT("stories");
  const cover =
    highlight.stories.find((s) => s.id === highlight.coverId) ??
    highlight.stories[0]!;
  const image = highlight.coverImage;
  return (
    <li className="story-item relative flex w-[70px] shrink-0 snap-start flex-col items-center md:w-[84px]">
      <button
        type="button"
        aria-label={t("highlightLabel", {
          name: highlight.title,
          count: highlight.stories.length,
        })}
        onClick={onOpen}
        className="focus-visible:ring-ring flex w-full cursor-pointer flex-col items-center gap-1.5 rounded-xl border-0 bg-transparent px-0 py-0.5 outline-none [-webkit-tap-highlight-color:transparent] focus-visible:ring-2"
      >
        <span
          className="story-ring size-[66px] md:size-[72px]"
          data-state="seen"
        >
          <span className="[container-type:inline-size] relative overflow-hidden rounded-full bg-[#2a2d33]">
            {image ? (
              <Image
                src={image}
                alt=""
                fill
                sizes="72px"
                className="bg-background object-cover"
              />
            ) : ring.store.isPlatform && !highlight.coverId ? (
              // Vendora's logo is its mark, not an image.
              <LogoMark size={72} className="bg-brand size-full" />
            ) : (
              <StoryFace story={cover} muted />
            )}
          </span>
        </span>
        <span className="text-badge-text max-w-full truncate text-xs leading-tight font-medium md:text-[12.5px]">
          {ring.store.name}
        </span>
      </button>
      {onEdit && (
        <button
          type="button"
          aria-label={t("editHighlight", { name: highlight.title })}
          onClick={onEdit}
          className="bg-foreground border-background absolute end-1 top-11 box-content grid size-[22px] cursor-pointer place-items-center rounded-full border-[2.5px] p-0 text-white transition-transform hover:scale-110 md:end-2 md:top-12"
        >
          <Icon icon={PencilEdit02Icon} size={12} />
        </button>
      )}
    </li>
  );
}

/** Rename a highlight, reorder or take out its stories, or delete it. */
function EditHighlight({
  highlight,
  onClose,
}: {
  highlight: Highlight | null;
  onClose: () => void;
}) {
  const t = useT("stories");
  return (
    <ResponsiveDialog
      open={!!highlight}
      onOpenChange={(open) => !open && onClose()}
    >
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader title={t("editTitle")} />
        {highlight && (
          <EditForm key={highlight.id} highlight={highlight} onDone={onClose} />
        )}
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

function EditForm({
  highlight,
  onDone,
}: {
  highlight: Highlight;
  onDone: () => void;
}) {
  const t = useT("stories");
  const errorText = useErrorText();
  const refresh = useRefreshStories();
  const [title, setTitle] = useState(highlight.title);
  const [stories, setStories] = useState(highlight.stories);
  const [coverId, setCoverId] = useState(
    highlight.coverId ?? highlight.stories[0]?.id ?? null,
  );
  // Its own image instead of a story (sellers pick or upload one, owner).
  const [image, setImage] = useState<ImageValue | null>(
    highlight.coverImage ? { url: highlight.coverImage } : null,
  );
  // A cover taken out falls back to the first story.
  const cover = stories.some((s) => s.id === coverId)
    ? coverId
    : (stories[0]?.id ?? null);
  const storyCover = image ? null : cover;
  const [busy, setBusy] = useState<"save" | "delete" | null>(null);
  const [confirming, setConfirming] = useState(false);
  const fail = (e: Error) =>
    toast.error(errorText(e), { duration: TOAST_MS.error });
  const move = (i: number, by: number) =>
    setStories((list) => {
      const next = [...list];
      [next[i], next[i + by]] = [next[i + by]!, next[i]!];
      return next;
    });
  const before = {
    title: highlight.title,
    storyIds: highlight.stories.map((s) => s.id),
    coverId: highlight.coverId,
    coverImage: highlight.coverImage,
  };

  const save = () => {
    if (busy || !title.trim()) return;
    setBusy("save");
    const storyIds = stories.map((s) => s.id);
    void updateHighlight(highlight.id, {
      title: title.trim(),
      storyIds,
      coverId: cover,
      ...(image?.file
        ? { coverFile: image.file }
        : { coverImage: image?.url ?? null }),
    })
      .then(() => {
        onDone();
        void refresh();
        toast.success(t("highlightSaved"), {
          duration: TOAST_MS.undo,
          className: "toast-undo",
          action: {
            label: t("undo"),
            onClick: () =>
              void updateHighlight(highlight.id, before).then(refresh, fail),
          },
        });
      }, fail)
      .finally(() => setBusy(null));
  };
  // Its expired stories go with it, so this asks first and has no Undo.
  const remove = () => {
    if (busy) return;
    setBusy("delete");
    void deleteHighlight(highlight.id)
      .then(() => {
        onDone();
        void refresh();
        toast.success(t("highlightDeleted"));
      }, fail)
      .finally(() => setBusy(null));
  };

  if (confirming)
    return (
      <>
        <ResponsiveDialogBody>
          <p className="text-muted-foreground m-0 text-sm leading-normal">
            {t("deleteHighlightText", { name: highlight.title })}
          </p>
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter confirm>
          <Button
            variant="destructive"
            loading={busy === "delete"}
            onClick={remove}
          >
            {t("deleteHighlight")}
          </Button>
          <Button variant="secondary" onClick={() => setConfirming(false)}>
            {t("cancel")}
          </Button>
        </ResponsiveDialogFooter>
      </>
    );
  return (
    <>
      <ResponsiveDialogBody>
        <label className="flex flex-col gap-2">
          <span className="text-sm font-semibold">{t("highlightName")}</span>
          <Input
            value={title}
            maxLength={30}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold">{t("coverImage")}</span>
          <ImageUpload
            value={image}
            onChange={setImage}
            label={t("coverImage")}
            round
          />
        </div>
        <ul aria-label={t("highlightStories")} className="m-0 list-none p-0">
          {stories.map((s, i) => (
            <li
              key={s.id}
              className="border-border flex min-h-16 items-center gap-3 border-b py-1.5 last:border-b-0"
            >
              {/* The thumbnail picks the cover (owner, 2026-12-29). */}
              <button
                type="button"
                aria-pressed={storyCover === s.id}
                aria-label={t("useAsCover")}
                onClick={() => {
                  setCoverId(s.id);
                  setImage(null);
                }}
                className="focus-visible:ring-ring relative shrink-0 cursor-pointer rounded-md border-0 bg-transparent p-0 outline-none focus-visible:ring-2"
              >
                <span
                  className={cn(
                    "[container-type:inline-size] relative block h-[52px] w-[30px] overflow-hidden rounded-md bg-[#2a2d33] transition-shadow duration-200",
                    storyCover === s.id &&
                      "shadow-[0_0_0_2px_var(--background),0_0_0_3.5px_var(--brand)]",
                  )}
                >
                  <StoryFace story={s} muted />
                </span>
              </button>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm">
                  {s.caption ??
                    s.products[0]?.title ??
                    t("story", { n: i + 1 })}
                </span>
                <span
                  className="text-link grid text-xs font-medium transition-[grid-template-rows] duration-200"
                  style={{
                    gridTemplateRows: storyCover === s.id ? "1fr" : "0fr",
                  }}
                >
                  <span className="min-h-0 overflow-hidden">{t("cover")}</span>
                </span>
              </span>
              {/* Close together (owner, 2026-12-29). */}
              <span className="-me-2 flex shrink-0 items-center">
                <Button
                  variant="icon"
                  className="size-9 before:inset-0 [&>[data-ripple]]:inset-0"
                  aria-label={t("moveUp")}
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                >
                  <Icon icon={ArrowUp01Icon} />
                </Button>
                <Button
                  variant="icon"
                  className="size-9 before:inset-0 [&>[data-ripple]]:inset-0"
                  aria-label={t("moveDown")}
                  disabled={i === stories.length - 1}
                  onClick={() => move(i, 1)}
                >
                  <Icon icon={ArrowDown01Icon} />
                </Button>
                <Button
                  variant="icon"
                  className="size-9 before:inset-0 [&>[data-ripple]]:inset-0"
                  aria-label={t("takeOut")}
                  disabled={stories.length === 1}
                  onClick={() =>
                    setStories((list) => list.filter((x) => x.id !== s.id))
                  }
                >
                  <Icon icon={Cancel01Icon} />
                </Button>
              </span>
            </li>
          ))}
        </ul>
      </ResponsiveDialogBody>
      <ResponsiveDialogFooter>
        <Button
          size="lg"
          disabled={!title.trim()}
          loading={busy === "save"}
          onClick={save}
        >
          {t("save")}
        </Button>
        <Button variant="danger" loading={busy === "delete"} onClick={remove}>
          {t("deleteHighlight")}
        </Button>
      </ResponsiveDialogFooter>
    </>
  );
}
