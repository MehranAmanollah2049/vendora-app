"use client";

import {
  Add01Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
} from "@hugeicons/core-free-icons";
import { useEffect, useState } from "react";

import { SliderDots, useSlider } from "~/components/slider";
import { useHydrated } from "~/hooks/use-hydrated";
import { Collapse } from "~/components/collapse";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import {
  StoryAvatar,
  StoryRing as Ring,
  type RingState,
} from "~/modules/stories/components/story-avatar";
import { allSeen, rowOrder } from "~/modules/stories/order";
import {
  useCanPost,
  useLiveStories,
  useMyStories,
  useOwnStories,
  useStoryFeed,
} from "~/modules/stories/queries";
import type { StoryStore } from "~/modules/stories/types";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";

import { NewStoriesDialog } from "./new-stories-dialog";
import { useStoryHost } from "./story-host";

/**
 * The home stories row (PRD §4.26, boards `HomeStories`, `MobileHomeStories`):
 * desktop under the hero with its title row, phones under the top bar with
 * no title. "Your story" first for sellers and admins.
 */
/** Rows join the live channel once their page has settled. */
const LIVE_AFTER_MS = 1500;

export function StoriesRow({ className }: { className?: string }) {
  const t = useT("stories");
  const feed = useStoryFeed();
  useLiveStories(LIVE_AFTER_MS);
  const own = useOwnStories();
  const canPost = useCanPost();
  const { seen, ready } = useMyStories();
  const [adding, setAdding] = useState(false);
  const [posting, setPosting] = useState(false);
  const ownId = own.data?.store.id;
  const others = rowOrder(
    (feed.data ?? []).filter((r) => r.store.id !== ownId),
    seen,
  );
  const ownRing = own.data?.stories.length ? own.data : null;
  const host = useStoryHost([...(ownRing ? [ownRing] : []), ...others]);

  // No loading state (owner, 2026-12-29): hidden until the feed, what this
  // person watched and their own ring are all here, so the order never
  // changes on screen; then it opens. Nothing to watch, no row.
  const show =
    !feed.isPending &&
    ready &&
    (!canPost || !own.isPending) &&
    (others.length > 0 || canPost);
  const open = useNextFrame(show);
  const items = [
    ...(canPost && own.data
      ? [
          <StoryItem
            key="own"
            store={own.data.store}
            label={t("yourStory")}
            state={
              posting
                ? "upload"
                : ownRing
                  ? allSeen(ownRing, seen)
                    ? "seen"
                    : "new"
                  : "none"
            }
            // One sequence, your story first: back from the first store
            // comes to it (owner, 2026-12-30).
            onOpen={() =>
              ownRing ? host.open(ownRing.store.slug) : setAdding(true)
            }
            onAdd={() => setAdding(true)}
            ariaLabel={
              ownRing
                ? t("ringLabel", {
                    name: t("yourStory"),
                    count: ownRing.stories.length,
                  })
                : t("addStories")
            }
          />,
        ]
      : []),
    ...others.map((ring) => {
      const done = allSeen(ring, seen);
      return (
        <StoryItem
          key={ring.store.id}
          store={ring.store}
          label={ring.store.name}
          state={done ? "seen" : "new"}
          onOpen={() => host.open(ring.store.slug)}
          ariaLabel={t(done ? "ringLabelSeen" : "ringLabel", {
            name: ring.store.name,
            count: ring.stories.length,
          })}
        />
      );
    }),
  ];
  return (
    <>
      {/* The page's gap between sections (28px phones, 48px desktop) lives
          inside the opening box, so it opens with the row instead of snapping
          in; phones sit it 8px closer to the top bar (owner, 2026-12-29). */}
      <Collapse
        show={open}
        soft
        className={cn("max-md:-mt-2 max-md:-mb-5 md:-mt-12", className)}
      >
        <div className="max-md:pb-5 md:pt-12">
          <Track items={items} />
        </div>
      </Collapse>
      {host.viewer}
      {canPost && (
        <NewStoriesDialog
          open={adding}
          onOpenChange={setAdding}
          onPosting={setPosting}
        />
      )}
    </>
  );
}

/** `on`, a frame after it turns on: the row opens with the page's first
 * render in the browser (the profile's), and an animation started in that
 * same busy render loses its first frames and looks like a jump (owner,
 * 2026-12-29). */
function useNextFrame(on: boolean) {
  // Already on as it mounts: back from another page with everything known,
  // so it is simply there; only a page load opens it (owner, 2026-12-29).
  const [ready, setReady] = useState(on);
  useEffect(() => {
    if (!on || ready) return;
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, [on, ready]);
  return on && ready;
}

function Track({ items }: { items: React.ReactNode[] }) {
  const t = useT("stories");
  const hydrated = useHydrated();
  const { ref, at, count, go } = useSlider(items.length, {
    breakpoints: { "(max-width: 767.98px)": { active: false } },
    slidesToScroll: 4,
    containScroll: "trimSnaps",
  });
  return (
    <section
      aria-label={t("title")}
      className="mx-auto flex w-full max-w-[1320px] flex-col gap-3.5 md:px-6"
    >
      <div className="flex items-end gap-4 max-md:hidden">
        <div className="flex flex-col gap-1">
          <h2 className="m-0 text-xl font-bold ltr:tracking-[-0.02em]">
            {t("title")}
          </h2>
          <span className="text-muted-foreground text-sm">{t("subtitle")}</span>
        </div>
        {count > 1 && (
          <div className="ms-auto flex items-center gap-1">
            <Button
              variant="icon"
              aria-label={t("previous")}
              disabled={!hydrated || at === 0}
              onClick={() => go(at - 1)}
              className="size-8 before:inset-0 [&>[data-ripple]]:inset-0 [&>svg]:size-[18px]"
            >
              <Icon icon={ArrowLeft01Icon} size={18} flip />
            </Button>
            <SliderDots
              at={at}
              count={count}
              go={go}
              label={(n) => t("page", { n, total: count })}
              dotClassName="bg-foreground/18 data-current:bg-foreground size-1.5 data-current:w-[18px]"
            />
            <Button
              variant="icon"
              aria-label={t("next")}
              disabled={!hydrated || at === count - 1}
              onClick={() => go(at + 1)}
              className="size-8 before:inset-0 [&>[data-ripple]]:inset-0 [&>svg]:size-[18px]"
            >
              <Icon icon={ArrowRight01Icon} size={18} flip />
            </Button>
          </div>
        )}
      </div>
      <div
        ref={ref}
        className="max-md:snap-row relative py-0.5 select-none md:overflow-hidden"
      >
        <ul className="m-0 flex list-none gap-3 p-0 max-md:w-max max-md:px-4 md:gap-4">
          {items}
        </ul>
      </div>
    </section>
  );
}

/** One store in a row: its round logo in the ring, its name under it. */
export function StoryItem({
  store,
  label,
  state,
  ariaLabel,
  onOpen,
  onAdd,
}: {
  store: StoryStore;
  label: string;
  state: RingState;
  ariaLabel: string;
  onOpen: () => void;
  /** "Your story": the + badge. */
  onAdd?: () => void;
}) {
  const t = useT("stories");
  const hydrated = useHydrated();
  return (
    <li className="story-item relative flex w-[70px] shrink-0 snap-start flex-col items-center md:w-[84px]">
      <button
        type="button"
        disabled={!hydrated}
        aria-label={ariaLabel}
        onClick={onOpen}
        className="focus-visible:ring-ring flex w-full cursor-pointer flex-col items-center gap-1.5 rounded-xl border-0 bg-transparent px-0 py-0.5 outline-none [-webkit-tap-highlight-color:transparent] focus-visible:ring-2"
      >
        <span className="contents md:hidden">
          <Ring state={state} size={66} progress={1}>
            <StoryAvatar
              name={store.name}
              image={store.logo}
              isPlatform={store.isPlatform}
              size={56}
            />
          </Ring>
        </span>
        <span className="contents max-md:hidden">
          <Ring state={state} size={76} progress={1}>
            <StoryAvatar
              name={store.name}
              image={store.logo}
              isPlatform={store.isPlatform}
              size={64}
            />
          </Ring>
        </span>
        <span
          data-label
          className={cn(
            "max-w-full truncate text-xs leading-tight font-medium md:text-[12.5px]",
            state === "seen" && !onAdd
              ? "text-muted-foreground font-normal"
              : "text-badge-text",
          )}
        >
          {label}
        </span>
      </button>
      {onAdd && (
        <button
          type="button"
          aria-label={t("addStories")}
          disabled={!hydrated}
          onClick={onAdd}
          className="bg-brand border-background absolute start-[calc(50%+14px)] top-12 box-content grid size-[22px] cursor-pointer place-items-center rounded-full border-[2.5px] p-0 text-white transition-transform hover:scale-110 md:start-[calc(50%+18px)] md:top-14"
        >
          <Icon icon={Add01Icon} size={14} />
        </button>
      )}
    </li>
  );
}
