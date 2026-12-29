"use client";

import {
  ArrowRight01Icon,
  BubbleChatIcon,
  Cancel01Icon,
  Delete02Icon,
  FavouriteIcon,
  ViewIcon,
} from "@hugeicons/core-free-icons";
import { useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import Image from "next/image";
import { useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { Link, usePathname } from "~/i18n/navigation";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatMoney } from "~/lib/money";
import { useMe } from "~/modules/auth/queries";
import { withReturnTo } from "~/modules/auth/return-to";
import { useErrorText } from "~/modules/auth/use-error-text";
import type { ProductCardData } from "~/modules/products/types";
import { StoryAvatar } from "~/modules/stories/components/story-avatar";
import { storyKeys } from "~/modules/stories/keys";
import {
  createHighlight,
  deleteComment,
  recordShopClick,
  restoreComment,
  updateHighlight,
  useOwnHighlights,
  usePostComment,
  useStoryComments,
  useStoryViewers,
} from "~/modules/stories/queries";
import type { Story } from "~/modules/stories/types";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Skeleton } from "~/ui/skeleton";
import { TOAST_MS } from "~/ui/sonner";

import { useAgo } from "./use-ago";

export type Panel = "comments" | "shop" | "viewers" | "highlight";

/**
 * A sheet over the story (PRD §4.26): it rises over the bottom 58%, and
 * scrolling its list up moves it up until it fills the story, its corners and
 * grabber fading out as it merges with the window. Its header drags down to
 * close it, as does a tap on the dimmed story above.
 */
export function StorySheet({
  title,
  count,
  leaving,
  onClose,
  footer,
  children,
}: {
  title: string;
  count?: string;
  leaving: boolean;
  onClose: () => void;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const t = useT("stories");
  const [merge, setMerge] = useState(0);
  const [dy, setDy] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<number | null>(null);
  const radius = Math.round(20 * (1 - merge) * 10) / 10;
  return (
    <>
      <div
        className="sv-sheets"
        data-out={leaving || undefined}
        onScroll={(e) => {
          const el = e.currentTarget;
          setMerge(Math.min(1, el.scrollTop / (el.clientHeight * 0.42)));
        }}
      >
        <div className="sv-gap" onClick={onClose} aria-hidden />
        <div
          className="sv-sheet"
          role="dialog"
          aria-label={title}
          data-drag={dragging || undefined}
          style={{
            transform: `translateY(${dy}px)`,
            borderRadius: `${radius}px ${radius}px 0 0`,
          }}
        >
          <div
            className="sv-sheet-top"
            onPointerDown={(e) => {
              if (e.button > 0 || (e.target as Element).closest("button")) {
                return;
              }
              start.current = e.clientY;
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (start.current === null) return;
              setDragging(true);
              setDy(Math.max(0, e.clientY - start.current));
            }}
            onPointerUp={() => {
              if (start.current === null) return;
              start.current = null;
              setDragging(false);
              if (dy > 110) onClose();
              else setDy(0);
            }}
            onPointerCancel={() => {
              start.current = null;
              setDragging(false);
              setDy(0);
            }}
          >
            <span
              className="sv-grab"
              aria-hidden
              style={{ opacity: 1 - merge }}
            />
            <div className="sv-sheet-head">
              <h2>
                {title}
                {count !== undefined && <small>{count}</small>}
              </h2>
              <Button variant="icon" aria-label={t("close")} onClick={onClose}>
                <Icon icon={Cancel01Icon} />
              </Button>
            </div>
          </div>
          <div className="sv-sheet-body">{children}</div>
        </div>
      </div>
      {footer && (
        <div className="sv-sheet-foot" data-out={leaving || undefined}>
          {footer}
        </div>
      )}
    </>
  );
}

function Empty({
  icon,
  title,
  text,
}: {
  icon: typeof ViewIcon;
  title: string;
  text: string;
}) {
  return (
    <div className="mx-0 my-auto flex flex-col items-center gap-1.5 px-2 py-8 text-center">
      <span className="bg-muted text-muted-foreground mb-1 grid size-12 place-items-center rounded-[14px]">
        <Icon icon={icon} />
      </span>
      <b className="text-[15px] font-semibold">{title}</b>
      <p className="text-muted-foreground m-0 text-sm leading-normal">{text}</p>
    </div>
  );
}

function Rows() {
  return Array.from({ length: 3 }, (_, i) => (
    <div key={i} className="flex items-center gap-3 py-2.5">
      <Skeleton className="size-9 rounded-full" />
      <div className="flex flex-1 flex-col gap-1.5">
        <Skeleton className="h-3.5 w-24" />
        <Skeleton className="h-3.5 w-40" />
      </div>
    </div>
  ));
}

/** Comments: public to everyone who watches; the author, the store's seller
 * and admins delete (with Undo). */
export function CommentsPanel({
  story,
  mine,
  leaving,
  onClose,
}: {
  story: Story;
  mine: boolean;
  leaving: boolean;
  onClose: () => void;
}) {
  const t = useT("stories");
  const ago = useAgo();
  const pathname = usePathname();
  const errorText = useErrorText();
  const client = useQueryClient();
  const { data: me } = useMe();
  const comments = useStoryComments(story.id, true);
  const post = usePostComment(story.id);
  const [draft, setDraft] = useState("");
  const list = comments.data?.pages.flatMap((p) => p.data) ?? [];
  const refresh = () => client.invalidateQueries({ queryKey: storyKeys.all });
  const send = () => {
    const body = draft.trim();
    if (!body || post.isPending) return;
    post.mutate(body, {
      onSuccess: () => setDraft(""),
      onError: (e) => toast.error(errorText(e), { duration: TOAST_MS.error }),
    });
  };
  const remove = (id: string) =>
    void deleteComment(id).then(
      () => {
        void refresh();
        toast.success(t("commentDeleted"), {
          duration: TOAST_MS.undo,
          className: "toast-undo",
          action: {
            label: t("undo"),
            onClick: () =>
              void restoreComment(id).then(refresh, (e: Error) =>
                toast.error(errorText(e), { duration: TOAST_MS.error }),
              ),
          },
        });
      },
      (e: Error) => toast.error(errorText(e), { duration: TOAST_MS.error }),
    );
  const canDelete = (authorId: string) =>
    !!me && (me.id === authorId || mine || me.role === "admin");

  return (
    <StorySheet
      title={t("comments")}
      count={comments.data ? String(list.length) : undefined}
      leaving={leaving}
      onClose={onClose}
      footer={
        me ? (
          <>
            <input
              className="bg-muted focus:border-foreground focus:bg-background h-11 min-w-0 flex-1 rounded-full border border-transparent px-4 text-sm transition-colors outline-none"
              aria-label={t("addComment")}
              placeholder={t("addComment")}
              maxLength={300}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  send();
                }
              }}
            />
            <Button
              variant="ghost"
              className="text-link"
              disabled={!draft.trim()}
              loading={post.isPending}
              onClick={send}
            >
              {t("post")}
            </Button>
          </>
        ) : (
          <Button
            className="flex-1"
            nativeButton={false}
            render={<Link href={withReturnTo("/login", pathname)} />}
          >
            {t("signInToComment")}
          </Button>
        )
      }
    >
      {comments.isPending ? (
        <Rows />
      ) : list.length === 0 ? (
        <Empty
          icon={BubbleChatIcon}
          title={t("noComments")}
          text={t("noCommentsText")}
        />
      ) : (
        list.map((c) => (
          <div key={c.id} className="flex items-start gap-3 py-2.5">
            <StoryAvatar
              name={c.author.name}
              image={c.author.avatarUrl}
              isPlatform={c.author.isPlatform}
              size={36}
            />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm leading-normal">
              <span className="flex flex-wrap items-center gap-2">
                <b className="font-semibold">{c.author.name}</b>
                {c.author.seller && (
                  <span className="text-link bg-brand-soft inline-flex h-5 items-center rounded-full px-2 text-[11px] leading-none font-semibold">
                    {t("seller")}
                  </span>
                )}
                <small className="text-faint text-xs">{ago(c.createdAt)}</small>
              </span>
              <p className="text-badge-text m-0 [overflow-wrap:anywhere]">
                {c.body}
              </p>
            </div>
            {canDelete(c.author.id) && (
              <Button
                variant="icon"
                className="text-faint -mt-1"
                aria-label={t("deleteCommentBy", { name: c.author.name })}
                onClick={() => remove(c.id)}
              >
                <Icon icon={Delete02Icon} size={18} />
              </Button>
            )}
          </div>
        ))
      )}
      {comments.hasNextPage && (
        <Button
          variant="ghost"
          loading={comments.isFetchingNextPage}
          onClick={() => void comments.fetchNextPage()}
        >
          {t("moreComments")}
        </Button>
      )}
    </StorySheet>
  );
}

/** "Shop this story": every product still on sale, each opens its page. */
export function ShopPanel({
  story,
  leaving,
  onClose,
}: {
  story: Story;
  leaving: boolean;
  onClose: () => void;
}) {
  const t = useT("stories");
  const locale = useLocale() as Locale;
  return (
    <StorySheet
      title={t("shopTitle")}
      count={String(story.products.length)}
      leaving={leaving}
      onClose={onClose}
    >
      {story.products.map((p) => (
        <ProductRow key={p.id} product={p} storyId={story.id} locale={locale} />
      ))}
    </StorySheet>
  );
}

function ProductRow({
  product,
  storyId,
  locale,
}: {
  product: ProductCardData;
  storyId: string;
  locale: Locale;
}) {
  return (
    <Link
      href={`/p/${product.id}/${product.slug}`}
      onClick={() => recordShopClick(storyId)}
      className="hover:bg-muted focus-visible:ring-ring -mx-2 flex items-center gap-3 rounded-xl p-2 transition-colors outline-none focus-visible:ring-2"
    >
      <span className="bg-muted grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl">
        {product.image && (
          <Image
            src={product.image}
            alt=""
            width={56}
            height={56}
            className="size-12 object-contain"
          />
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <b className="line-clamp-2 text-sm leading-snug font-medium">
          {product.title}
        </b>
        <span className="font-price flex items-baseline gap-1.5 text-[15px] font-extrabold tabular-nums">
          {formatMoney(product.price, locale)}
          {product.oldPrice !== null && (
            <s className="text-faint text-xs font-medium">
              {formatMoney(product.oldPrice, locale)}
            </s>
          )}
        </span>
      </span>
      <Icon icon={ArrowRight01Icon} size={18} flip className="text-rail" />
    </Link>
  );
}

/** Who watched, and a heart for who liked (the store's seller only). */
export function ViewersPanel({
  storyId,
  views,
  leaving,
  onClose,
}: {
  storyId: string;
  views: string;
  leaving: boolean;
  onClose: () => void;
}) {
  const t = useT("stories");
  const viewers = useStoryViewers(storyId, true);
  const list = viewers.data?.pages.flatMap((p) => p.data) ?? [];
  return (
    <StorySheet
      title={t("viewers")}
      count={views}
      leaving={leaving}
      onClose={onClose}
    >
      {viewers.isPending ? (
        <Rows />
      ) : list.length === 0 ? (
        <Empty icon={ViewIcon} title={t("noViews")} text={t("noViewsText")} />
      ) : (
        list.map((v, i) => (
          <div key={i} className="flex min-h-13 items-center gap-3">
            <StoryAvatar name={v.name} image={v.avatarUrl} size={36} />
            <b className="flex-1 text-sm font-medium">{v.name}</b>
            {v.liked && (
              <Icon
                icon={FavouriteIcon}
                size={18}
                label={t("liked")}
                className="text-[#e11d48] [&_path]:fill-current"
              />
            )}
          </div>
        ))
      )}
      {viewers.hasNextPage && (
        <Button
          variant="ghost"
          loading={viewers.isFetchingNextPage}
          onClick={() => void viewers.fetchNextPage()}
        >
          {t("moreViewers")}
        </Button>
      )}
    </StorySheet>
  );
}

/** Add to highlight: tick existing ones, or name a new one. */
export function HighlightPanel({
  story,
  leaving,
  onClose,
}: {
  story: Story;
  leaving: boolean;
  onClose: () => void;
}) {
  const t = useT("stories");
  const errorText = useErrorText();
  const client = useQueryClient();
  const highlights = useOwnHighlights(true);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const list = highlights.data ?? [];
  const taken = list.some(
    (h) => h.title.toLowerCase() === name.trim().toLowerCase(),
  );
  const done = () => client.invalidateQueries({ queryKey: storyKeys.all });
  const fail = (e: unknown) =>
    toast.error(errorText(e), { duration: TOAST_MS.error });
  const toggle = (id: string, on: boolean, ids: string[]) =>
    void updateHighlight(id, {
      storyIds: on ? [...ids, story.id] : ids.filter((x) => x !== story.id),
    }).then(done, fail);
  const add = () => {
    if (!name.trim() || taken) return;
    setBusy(true);
    void createHighlight(name.trim(), [story.id])
      .then(() => {
        setName("");
        return done();
      }, fail)
      .finally(() => setBusy(false));
  };
  return (
    <StorySheet
      title={t("addToHighlight")}
      leaving={leaving}
      onClose={onClose}
      footer={
        <Button className="flex-1" onClick={onClose}>
          {t("done")}
        </Button>
      }
    >
      <p className="text-muted-foreground mt-3 mb-1 text-sm leading-normal">
        {t("highlightNote")}
      </p>
      {highlights.isPending ? (
        <Rows />
      ) : (
        list.map((h) => {
          const on = h.storyIds.includes(story.id);
          return (
            <label
              key={h.id}
              className="flex min-h-14 cursor-pointer items-center gap-3"
            >
              <span className="border-rail size-11 shrink-0 rounded-full border-[1.5px] p-0.5">
                <span className="bg-muted block size-full rounded-full" />
              </span>
              <b className="flex-1 text-sm font-medium">{h.title}</b>
              <input
                type="checkbox"
                className="accent-foreground size-5"
                checked={on}
                onChange={() => toggle(h.id, !on, h.storyIds)}
              />
            </label>
          );
        })
      )}
      <div className="flex gap-2 pt-3 pb-1">
        <input
          className="bg-muted focus:border-foreground focus:bg-background h-11 min-w-0 flex-1 rounded-full border border-transparent px-4 text-sm transition-colors outline-none"
          aria-label={t("newHighlight")}
          placeholder={t("newHighlight")}
          maxLength={30}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
        />
        <Button
          variant="secondary"
          disabled={!name.trim() || taken}
          loading={busy}
          onClick={add}
        >
          {t("add")}
        </Button>
      </div>
    </StorySheet>
  );
}
