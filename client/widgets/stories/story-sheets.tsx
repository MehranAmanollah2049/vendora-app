"use client";

import {
  ArrowRight01Icon,
  BubbleChatIcon,
  Cancel01Icon,
  Delete02Icon,
  MoreHorizontalIcon,
  PencilEdit02Icon,
  SentIcon,
  Tick02Icon,
  ViewIcon,
} from "@hugeicons/core-free-icons";
import { useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useLocale } from "next-intl";
import Image from "next/image";
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";

import { AnimatedNumber } from "~/components/animated-number";
import { compact } from "~/lib/numbers";
import { Glide } from "~/components/glide";
import { ReactionIcon } from "~/components/reaction-button";
import { Swap } from "~/components/swap";
import { PHONE_QUERY, useMediaQuery } from "~/hooks/use-media-query";
import { Link, usePathname } from "~/i18n/navigation";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import type { Paginated } from "~/lib/api-client";
import { debounceTaps } from "~/lib/debounce-taps";
import { formatMoney } from "~/lib/money";
import { cn } from "~/lib/utils";
import { useMe } from "~/modules/auth/queries";
import { withReturnTo } from "~/modules/auth/return-to";
import { useErrorText } from "~/modules/auth/use-error-text";
import type { ProductCardData } from "~/modules/products/types";
import { HighlightCover } from "~/modules/stories/components/highlight-cover";
import { StoryAvatar } from "~/modules/stories/components/story-avatar";
import { storyKeys } from "~/modules/stories/keys";
import {
  createHighlight,
  deleteComment,
  editComment,
  editStory,
  likeComment,
  markCommentLike,
  recordShopClick,
  restoreComment,
  updateHighlight,
  useOwnHighlights,
  usePostComment,
  useRefreshStories,
  useLikedComments,
  useStoryComments,
  useStoryViewers,
} from "~/modules/stories/queries";
import type {
  OwnHighlight,
  Story,
  StoryComment,
} from "~/modules/stories/types";
import { Button } from "~/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "~/ui/popover";
import { Ripple } from "~/ui/ripple";
import { Icon } from "~/ui/icon";
import { Skeleton } from "~/ui/skeleton";
import { TOAST_MS } from "~/ui/sonner";
import { StoryDetails } from "~/widgets/stories/new-stories-dialog";

import { HeartIcon } from "~/ui/heart";

import { useAgo } from "./use-ago";

export type Panel = "comments" | "shop" | "viewers" | "highlight" | "edit";

const commentLikeTap = debounceTaps<boolean>();

/**
 * A sheet over the story (PRD §4.26): it rises over the bottom 58%, and
 * scrolling its list up moves it up until it fills the story, its corners and
 * grabber fading out as it merges with the window. Its header drags down to
 * close it, as does a tap on the dimmed story above.
 */
export function StorySheet({
  title,
  count,
  fit = false,
  under = false,
  swap = false,
  leaving,
  onClose,
  footer,
  children,
}: {
  title: string;
  count?: ReactNode;
  /** As tall as its content (a ⋯ menu), not the list's 58%. */
  fit?: boolean;
  /** Handing over to the next sheet: it leaves without its dim. */
  under?: boolean;
  /** Taking over from a sheet: it comes over the same dim, with no fade. */
  swap?: boolean;
  leaving: boolean;
  onClose: () => void;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const t = useT("stories");
  // Kept from the first render: the sheet it took over from leaves soon.
  const [swapIn] = useState(swap);
  const [merge, setMerge] = useState(0);
  const [dy, setDy] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  // Where a pull on the list began (null: the list scrolls), and the finger's
  // last spot and speed (px/ms), so a flick closes the sheet too.
  const pulled = useRef<number | null>(null);
  const touch = useRef({ ok: false, y: 0 });
  const last = useRef({ y: 0, t: 0, v: 0 });
  const radius = Math.round(20 * (1 - merge) * 10) / 10;
  const pull = (y: number, from: number) => {
    const l = last.current;
    const now = performance.now();
    l.v = (y - l.y) / Math.max(1, now - l.t);
    l.y = y;
    l.t = now;
    setDragging(true);
    setDy(Math.max(0, y - from));
  };
  const grab = (y: number) => {
    last.current = { y, t: performance.now(), v: 0 };
  };
  const release = (cancelled = false) => {
    setDragging(false);
    if (!cancelled && (dy > 110 || (dy > 10 && last.current.v > 0.4))) {
      onClose();
    } else setDy(0);
  };
  // As on a native sheet, pulling the list down from its top drags the sheet
  // (owner, 2026-12-30). Native listeners: React's touchmove is passive, and
  // the pull must stop the browser's own overscroll.
  const onTouch = useEffectEvent((e: TouchEvent) => {
    const el = box.current;
    const y = e.touches[0]?.clientY ?? 0;
    if (!el) return;
    if (e.type === "touchstart") {
      pulled.current = null;
      touch.current = {
        y,
        // The header drags by itself and a tap above the sheet closes it.
        ok: !(e.target as Element).closest(".sv-sheet-top, .sv-gap"),
      };
      return;
    }
    if (!touch.current.ok) return;
    if (e.type === "touchmove") {
      if (pulled.current === null) {
        // Only from the top, downwards, before the browser takes the scroll.
        if (el.scrollTop > 0 || y <= touch.current.y || !e.cancelable) return;
        pulled.current = y;
        grab(y);
      }
      if (e.cancelable) e.preventDefault();
      pull(y, pulled.current);
      return;
    }
    if (pulled.current === null) return;
    pulled.current = null;
    release(e.type === "touchcancel");
  });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const on = (e: TouchEvent) => onTouch(e);
    const kinds = ["touchstart", "touchmove", "touchend", "touchcancel"];
    for (const k of kinds)
      el.addEventListener(k, on as EventListener, {
        passive: k !== "touchmove",
      });
    return () => {
      for (const k of kinds) el.removeEventListener(k, on as EventListener);
    };
  }, []);
  return (
    <>
      <div
        ref={box}
        className="sv-sheets"
        data-fit={fit || undefined}
        data-under={under || undefined}
        data-swap={swapIn || undefined}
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
              grab(e.clientY);
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (start.current !== null) pull(e.clientY, start.current);
            }}
            onPointerUp={() => {
              if (start.current === null) return;
              start.current = null;
              release();
            }}
            onPointerCancel={() => {
              start.current = null;
              release(true);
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
          {footer && <div className="sv-sheet-foot">{footer}</div>}
        </div>
      </div>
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
    // From the top: the sheet runs past the visible part, so centring hides it.
    <div className="sv-empty flex flex-col items-center gap-1.5 px-2 pt-10 pb-8 text-center">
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

/** Comments: public to everyone who watches; members write, reply and edit
 * their own; anyone likes, guests by device; only admins delete (confirm,
 * then Undo; owner, 2026-12-30). Replies hang on one continuous
 * rail, as the product page's answers (PRD §12.4). */
export function CommentsPanel({
  story,
  write = false,
  leaving,
  onClose,
}: {
  story: Story;
  /** Opened to write one: the field takes focus (owner, 2026-12-30). */
  write?: boolean;
  leaving: boolean;
  onClose: () => void;
}) {
  const t = useT("stories");
  const pathname = usePathname();
  const errorText = useErrorText();
  const client = useQueryClient();
  const { data: me } = useMe();
  const comments = useStoryComments(story.id, true);
  const post = usePostComment(story.id);
  const liked = useLikedComments();
  const [draft, setDraft] = useState("");
  // Replying to a comment, or editing one's own: shown over the field.
  const [target, setTarget] = useState<Target | null>(null);
  // The last one stays in the strip while it closes.
  const [shownTarget, setShownTarget] = useState(target);
  if (target && target !== shownTarget) setShownTarget(target);
  const preview = target ?? shownTarget;
  const [saving, setSaving] = useState(false);
  // A comment's ⋯ on phones, the same sheet as this one; `out` plays its exit.
  const [actions, setActions] = useState<{
    comment: StoryComment;
    out: boolean;
    /** Handing over to the delete confirm: it leaves without its dim. */
    under?: boolean;
  } | null>(null);
  const closeActions = () => {
    if (!actions || actions.out) return;
    setActions({ ...actions, out: true });
    setTimeout(() => setActions(null), 220);
  };
  // The delete confirm, a sheet; `out` plays its exit.
  const [sheet, setSheet] = useState<{
    comment: StoryComment;
    out: boolean;
    /** Took over from the ⋯ sheet: its dim is already there. */
    swap?: boolean;
  } | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  // In the same tap that opened the sheet, so phones show the keyboard.
  useLayoutEffect(() => {
    if (write) input.current?.focus({ preventScroll: true });
  }, [write]);
  const list = comments.data?.pages.flatMap((p) => p.data) ?? [];
  const total = list.reduce((n, c) => n + 1 + c.replies.length, 0);
  const refresh = () => client.invalidateQueries({ queryKey: storyKeys.all });
  const failed = (e: Error) =>
    toast.error(errorText(e), { duration: TOAST_MS.error });

  type Data = InfiniteData<Paginated<StoryComment, CommentsMeta>>;
  const patch = (fn: (c: StoryComment) => StoryComment | null) =>
    client.setQueryData<Data>(
      storyKeys.comments(story.id),
      (data) =>
        data && {
          ...data,
          pages: data.pages.map((page) => ({
            ...page,
            data: page.data.flatMap((c) => {
              const top = fn(c);
              if (!top) return [];
              const replies = top.replies.flatMap((r) => fn(r) ?? []);
              return [{ ...top, replies }];
            }),
          })),
        },
    );

  const closeSheet = () => {
    if (!sheet || sheet.out) return;
    setSheet({ ...sheet, out: true });
    setTimeout(() => setSheet(null), 220);
  };
  const aim = (next: Target | null) => {
    setTarget(next);
    setDraft(next?.kind === "edit" ? next.comment.body : "");
    if (next) input.current?.focus();
  };
  const send = () => {
    const body = draft.trim();
    if (!body || post.isPending || saving) return;
    if (target?.kind === "edit") {
      setSaving(true);
      void editComment(target.comment.id, body)
        .then((updated) => {
          patch((c) =>
            c.id === updated.id
              ? { ...c, body: updated.body, edited: true }
              : c,
          );
          aim(null);
          // Saved: focus mode ends, as after posting (owner, 2026-12-30).
          input.current?.blur();
        }, failed)
        .finally(() => setSaving(false));
      return;
    }
    post.mutate(
      { body, parentId: target?.comment.id },
      {
        onSuccess: (made) => {
          const scrolled = add(made);
          aim(null);
          // Posted: focus mode ends by itself (owner, 2026-12-30), once the
          // new comment has slid open and the list is back at its top, so
          // the keyboard and the sheet go down after them, never during.
          const from = performance.now();
          const settle = () => {
            const t = performance.now() - from;
            if (t >= 260 && (scrolled() || t > 900)) input.current?.blur();
            else requestAnimationFrame(settle);
          };
          requestAnimationFrame(settle);
        },
        onError: failed,
      },
    );
  };
  // In the list at once, not after the refetch (it slides open): a comment
  // on top, as the server orders them, and a reply under its comment; a new
  // comment scrolls the list back to its top (owner, 2026-12-30). Returns
  // whether that scroll is over.
  const add = (made: StoryComment): (() => boolean) => {
    client.setQueryData<Data>(
      storyKeys.comments(story.id),
      (data) =>
        data && {
          ...data,
          pages: data.pages.map((page, i) => ({
            ...page,
            data: made.parentId
              ? page.data.map((c) =>
                  c.id === made.parentId
                    ? { ...c, replies: [...c.replies, made] }
                    : c,
                )
              : i === 0
                ? [{ ...made, replies: [] }, ...page.data]
                : page.data,
          })),
        },
    );
    const sheets = input.current?.closest(".sv-sheets");
    const top = sheets?.querySelector<HTMLElement>(".sv-gap")?.offsetHeight;
    if (
      !made.parentId &&
      sheets &&
      top !== undefined &&
      sheets.scrollTop > top
    ) {
      sheets.scrollTo({ top, behavior: "smooth" });
      return () => Math.abs(sheets.scrollTop - top) < 1;
    }
    return () => true;
  };
  const like = (c: StoryComment) => {
    const on = !liked.includes(c.id);
    const shift = (n: number) => (x: StoryComment) =>
      x.id === c.id ? { ...x, likeCount: Math.max(0, x.likeCount + n) } : x;
    markCommentLike(c.id, on);
    patch(shift(on ? 1 : -1));
    commentLikeTap(c.id, !on, on, (to) => {
      void likeComment(c.id, to).then(
        (count) =>
          patch((x) => (x.id === c.id ? { ...x, likeCount: count } : x)),
        (e: Error) => {
          markCommentLike(c.id, !to);
          patch(shift(to ? -1 : 1));
          failed(e);
        },
      );
    });
  };
  // Off the list at once (it slides away), then the server; Undo restores.
  const remove = (id: string) => {
    if (target?.comment.id === id) aim(null);
    patch((c) => (c.id === id ? null : c));
    void deleteComment(id).then(
      () => {
        void refresh();
        toast.success(t("commentDeleted"), {
          duration: TOAST_MS.undo,
          className: "toast-undo",
          action: {
            label: t("undo"),
            onClick: () => void restoreComment(id).then(refresh, failed),
          },
        });
      },
      (e: Error) => {
        void refresh();
        failed(e);
      },
    );
  };
  // Admins delete any comment, authors their own (owner, 2026-12-30).
  const canDelete = (c: StoryComment) =>
    me?.role === "admin" || me?.id === c.author.id;
  const row = (c: StoryComment) => (
    <Comment
      comment={c}
      liked={liked.includes(c.id)}
      onLike={() => like(c)}
      onReply={me ? () => aim({ kind: "reply", comment: c }) : undefined}
      onEdit={
        me?.id === c.author.id
          ? () => aim({ kind: "edit", comment: c })
          : undefined
      }
      onDelete={
        canDelete(c) ? () => setSheet({ comment: c, out: false }) : undefined
      }
      onMore={() => setActions({ comment: c, out: false })}
    />
  );
  const placeholder =
    target?.kind === "reply"
      ? t("replyTo", { name: target.comment.author.name })
      : t("addComment");

  return (
    <>
      <StorySheet
        title={t("comments")}
        count={
          comments.data ? (
            <AnimatedNumber value={total} options={compact(total, 1000)} />
          ) : undefined
        }
        leaving={leaving}
        onClose={onClose}
        footer={
          me ? (
            <div className="flex min-w-0 flex-1 flex-col">
              {/* What the field answers or edits, its × beside it. */}
              <div
                className="grid transition-[grid-template-rows] duration-250 ease-[cubic-bezier(0.2,0.8,0.2,1)]"
                style={{ gridTemplateRows: target ? "1fr" : "0fr" }}
              >
                <div className="min-h-0 overflow-hidden" inert={!target}>
                  {preview && (
                    <div className="flex items-start gap-2 pb-2.5">
                      <span className="bg-rail mt-0.5 w-[3px] self-stretch rounded-full" />
                      <span className="flex min-w-0 flex-1 flex-col text-[13px] leading-snug">
                        <b className="font-semibold">
                          {preview.kind === "edit"
                            ? t("editing")
                            : t("replyingTo", {
                                name: preview.comment.author.name,
                              })}
                        </b>
                        <span className="text-muted-foreground truncate">
                          {preview.comment.body}
                        </span>
                      </span>
                      <Button
                        variant="icon"
                        className="-my-2 -me-2"
                        aria-label={t(
                          preview.kind === "edit"
                            ? "cancelEdit"
                            : "cancelReply",
                        )}
                        onClick={() => aim(null)}
                      >
                        <Icon icon={Cancel01Icon} size={18} />
                      </Button>
                    </div>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {/* One line, but a textarea: iPhone offers "AutoFill Contact"
                    on text inputs whatever autoComplete says (owner). */}
                <textarea
                  ref={input}
                  rows={1}
                  wrap="off"
                  className="bg-muted focus:border-foreground/15 focus:bg-background h-11 min-w-0 flex-1 resize-none overflow-hidden rounded-full border border-transparent px-4 py-3 text-sm leading-5 transition-colors outline-none"
                  aria-label={placeholder}
                  placeholder={placeholder}
                  autoComplete="off"
                  enterKeyHint="send"
                  maxLength={300}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value.replace(/\n/g, " "))}
                  // Typing on a phone: the sheet fills the space above the
                  // keyboard and keeps to the essentials, as Instagram does.
                  // Done typing, it goes back as it was; already full height,
                  // it doesn't move at all (owner, 2026-12-30).
                  onFocus={(e) => {
                    const sheets = e.currentTarget.closest(".sv-sheets");
                    if (!sheets) return;
                    sheets.setAttribute("data-typing", "");
                    const full =
                      sheets.scrollTop >= sheets.clientHeight * 0.42 - 2;
                    sheets.toggleAttribute("data-lift", !full);
                  }}
                  onBlur={(e) => {
                    const sheets = e.currentTarget.closest(".sv-sheets");
                    sheets?.removeAttribute("data-typing");
                    sheets?.removeAttribute("data-lift");
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      send();
                    } else if (e.key === "Escape" && target) {
                      e.stopPropagation();
                      aim(null);
                    }
                  }}
                />
                {/* A round black send (owner), a tick while editing. */}
                <Button
                  variant="primary"
                  className="size-11 shrink-0 rounded-full px-0"
                  aria-label={t(target?.kind === "edit" ? "save" : "post")}
                  disabled={!draft.trim()}
                  loading={post.isPending || saving}
                  // Keeps the field focused, so the keyboard stays and the
                  // sheet doesn't move as the comment goes (owner).
                  onPointerDown={(e) => e.preventDefault()}
                  icon={
                    <Icon
                      icon={target?.kind === "edit" ? Tick02Icon : SentIcon}
                      size={20}
                    />
                  }
                  onClick={send}
                />
              </div>
            </div>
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
        <Swap
          id={comments.isPending ? "loading" : list.length ? "list" : "empty"}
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
            // Rows glide against the list, not the screen, so the sheet
            // moving (the keyboard going, focus mode ending) doesn't make
            // them slide back as if they had moved.
            <motion.div layoutRoot>
              <AnimatePresence initial={false}>
                {list.map((c) => (
                  <SlideRow key={c.id}>
                    <div
                      className={cn(
                        "relative py-2.5",
                        // The rail: from under the photo to the last elbow. The
                        // last reply covers it from where its elbow starts to
                        // curve, and it ends well inside that cover, so no
                        // sliver shows past the last reply at any zoom.
                        c.replies.length > 0 &&
                          "before:border-rail before:absolute before:start-[17.25px] before:top-[50px] before:bottom-6 before:border-s-[1.5px]",
                      )}
                    >
                      {row(c)}
                      {c.replies.length > 0 && (
                        <div className="ms-[17.25px]">
                          <AnimatePresence initial={false}>
                            {c.replies.map((r) => (
                              <SlideRow key={r.id} className="group">
                                <div className="before:border-rail group-last:after:bg-background relative ps-6 pt-2 before:pointer-events-none before:absolute before:start-0 before:top-3 before:z-1 before:h-2.5 before:w-[18px] before:rounded-es-[10px] before:border-s-[1.5px] before:border-b-[1.5px] group-last:after:absolute group-last:after:start-[-2px] group-last:after:top-3 group-last:after:bottom-0 group-last:after:w-[5px]">
                                  {row(r)}
                                </div>
                              </SlideRow>
                            ))}
                          </AnimatePresence>
                        </div>
                      )}
                    </div>
                  </SlideRow>
                ))}
              </AnimatePresence>
            </motion.div>
          )}
        </Swap>
        <More query={comments} label={t("moreComments")} />
      </StorySheet>
      {actions && (
        <StorySheet
          title={t("commentOptions")}
          fit
          under={actions.under}
          leaving={actions.out}
          onClose={closeActions}
        >
          <div
            role="menu"
            aria-label={t("commentOptions")}
            className="sv-actions"
          >
            {me?.id === actions.comment.author.id && (
              <button
                type="button"
                role="menuitem"
                className="sv-mi"
                onClick={() => {
                  closeActions();
                  aim({ kind: "edit", comment: actions.comment });
                }}
              >
                <Icon icon={PencilEdit02Icon} />
                {t("edit")}
              </button>
            )}
            {canDelete(actions.comment) && (
              <button
                type="button"
                role="menuitem"
                className="sv-mi"
                data-danger
                onClick={() => {
                  setActions({ ...actions, out: true, under: true });
                  setTimeout(() => setActions(null), 220);
                  setSheet({
                    comment: actions.comment,
                    out: false,
                    swap: true,
                  });
                }}
              >
                <Icon icon={Delete02Icon} />
                {t("delete")}
              </button>
            )}
          </div>
        </StorySheet>
      )}
      {sheet && (
        <>
          <div
            className="sv-backdrop z-7"
            data-swap={sheet.swap || undefined}
            data-out={sheet.out || undefined}
            onClick={closeSheet}
          />
          <div className="sv-clip">
            <div
              className="sv-confirm"
              data-out={sheet.out || undefined}
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="sv-comment-title"
              aria-describedby="sv-comment-text"
            >
              <h2
                id="sv-comment-title"
                className="font-display m-0 text-[17px] font-bold"
              >
                {t("deleteCommentTitle")}
              </h2>
              <p
                id="sv-comment-text"
                className="text-muted-foreground m-0 mb-2 text-sm leading-normal"
              >
                {t("deleteCommentText", {
                  count: sheet.comment.replies.length,
                })}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="secondary" onClick={closeSheet}>
                  {t("cancel")}
                </Button>
                <Button
                  variant="destructive"
                  onClick={() => {
                    closeSheet();
                    remove(sheet.comment.id);
                  }}
                >
                  {t("deleteCommentConfirm")}
                </Button>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
}

type CommentsMeta = { nextCursor: string | null };
type Target = { kind: "reply" | "edit"; comment: StoryComment };

/** One comment or reply: photo, name, time, text and Reply; at the end its
 * likes, then ⋯ (a popover) for who may edit or delete it. */
function Comment({
  comment: c,
  liked,
  onLike,
  onReply,
  onEdit,
  onDelete,
  onMore,
}: {
  comment: StoryComment;
  liked: boolean;
  onLike: () => void;
  onReply?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  /** Phones: ⋯ opens the comments' sheet instead of a popover. */
  onMore: () => void;
}) {
  const t = useT("stories");
  const ago = useAgo();
  const phone = useMediaQuery(PHONE_QUERY) === true;
  const [menu, setMenu] = useState(false);
  const reply = c.parentId !== null;
  const item = (run: () => void) => () => {
    setMenu(false);
    run();
  };
  return (
    <div className="flex items-start gap-3">
      <StoryAvatar
        name={c.author.name}
        image={c.author.avatarUrl}
        isPlatform={c.author.isPlatform}
        size={reply ? 28 : 36}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm leading-normal">
        <span className="flex flex-wrap items-center gap-2">
          <b className="font-semibold">{c.author.name}</b>
          {c.author.seller && (
            <span className="text-link bg-brand-soft inline-flex h-5 items-center rounded-full px-2 text-[11px] leading-none font-semibold">
              {t("seller")}
            </span>
          )}
          <small className="text-faint text-xs">
            {ago(c.createdAt)}
            {c.edited && ` · ${t("edited")}`}
          </small>
        </span>
        <Glide on={c.body}>
          <p className="text-badge-text m-0 [overflow-wrap:anywhere]">
            {c.body}
          </p>
        </Glide>
        {onReply && (
          <button
            type="button"
            onClick={onReply}
            className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring relative -ms-1.5 h-7 cursor-pointer self-start rounded-md border-0 bg-transparent px-1.5 text-[13px] font-medium transition-colors duration-200 outline-none focus-visible:ring-2"
          >
            <Ripple />
            {t("reply")}
          </button>
        )}
      </div>
      {/* Likes beside ⋯ (owner, 2026-12-29). */}
      <span className="-mt-1.5 flex shrink-0 items-center">
        <button
          type="button"
          aria-pressed={liked}
          aria-label={t(liked ? "unlike" : "like")}
          onClick={onLike}
          className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring relative flex h-8 min-w-8 cursor-pointer items-center justify-center gap-1 rounded-lg border-0 bg-transparent px-1.5 text-xs font-medium transition-colors duration-200 outline-none focus-visible:ring-2"
        >
          <Ripple />
          <ReactionIcon kind="save" on={liked} size={16} />
          <AnimatedNumber
            value={c.likeCount}
            options={compact(c.likeCount, 1000)}
          />
        </button>
        {(onEdit || onDelete) && phone && (
          <Button
            variant="icon"
            className="text-faint size-8 before:inset-0 [&>[data-ripple]]:inset-0"
            aria-label={t("commentMenuFor", { name: c.author.name })}
            onClick={onMore}
          >
            <Icon icon={MoreHorizontalIcon} size={18} />
          </Button>
        )}
        {(onEdit || onDelete) && !phone && (
          <Popover open={menu} onOpenChange={setMenu}>
            <PopoverTrigger
              render={
                <Button
                  variant="icon"
                  className="text-faint size-8 before:inset-0 [&>[data-ripple]]:inset-0"
                  aria-label={t("commentMenuFor", { name: c.author.name })}
                />
              }
            >
              <Icon icon={MoreHorizontalIcon} size={18} />
            </PopoverTrigger>
            <PopoverContent
              align="end"
              layerClassName="z-90"
              aria-label={t("commentOptions")}
              className="w-44 gap-0"
            >
              {onEdit && (
                <button
                  type="button"
                  onClick={item(onEdit)}
                  className={MENU_ROW}
                >
                  <Ripple />
                  <Icon icon={PencilEdit02Icon} size={18} />
                  {t("edit")}
                </button>
              )}
              {onDelete && (
                <button
                  type="button"
                  onClick={item(onDelete)}
                  className={cn(MENU_ROW, "text-link")}
                >
                  <Ripple />
                  <Icon icon={Delete02Icon} size={18} />
                  {t("delete")}
                </button>
              )}
            </PopoverContent>
          </Popover>
        )}
      </span>
    </div>
  );
}

/** A popover row, as the product page's ⋯ (`PostMenu`). */
const MENU_ROW =
  "hover:bg-muted focus-visible:ring-ring relative flex h-10 w-full cursor-pointer items-center gap-2.5 rounded-lg border-0 bg-transparent px-2.5 text-start text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset md:h-9 md:text-[13px]";

/** A comment row: it opens in place and moves when the list re-sorts; a
 * deleted one goes at once (owner, 2026-12-29). */
function SlideRow({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const reduce = useReducedMotion();
  const ease = [0.2, 0.8, 0.2, 1] as const;
  return (
    <motion.div
      layout={reduce ? false : "position"}
      initial={{ height: 0 }}
      animate={{ height: "auto" }}
      // A deleted comment just goes, no animation (owner, 2026-12-29).
      transition={{ duration: reduce ? 0 : 0.25, ease }}
      className={cn("overflow-clip [overflow-clip-margin:4px]", className)}
    >
      {children}
    </motion.div>
  );
}

/** Loads the next page as the list's end comes into view (PRD §14). */
function More({
  query,
  label,
}: {
  /** For screen readers, while the next page loads. */
  label: string;
  query: {
    hasNextPage: boolean;
    isFetchingNextPage: boolean;
    fetchNextPage: () => unknown;
  };
}) {
  const end = useRef<HTMLDivElement>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = query;
  useEffect(() => {
    if (!hasNextPage || isFetchingNextPage || !end.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry!.isIntersecting) void fetchNextPage();
    });
    observer.observe(end.current);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);
  if (!hasNextPage) return null;
  return (
    <div ref={end}>
      {isFetchingNextPage && (
        <>
          <span className="sr-only" role="status">
            {label}
          </span>
          <Rows />
        </>
      )}
    </div>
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
                icon={HeartIcon}
                size={18}
                label={t("liked")}
                className="text-[#e11d48] [&_path]:fill-current"
              />
            )}
          </div>
        ))
      )}
      <More query={viewers} label={t("moreViewers")} />
    </StorySheet>
  );
}

/** Edit story (PRD §4.26): a live story's caption and tagged products, as
 * when it was posted; the media stays. */
export function EditPanel({
  story,
  swap,
  leaving,
  onClose,
}: {
  story: Story;
  /** Opened from the ⋯ sheet, over its dim. */
  swap?: boolean;
  leaving: boolean;
  onClose: () => void;
}) {
  const t = useT("stories");
  const errorText = useErrorText();
  const refresh = useRefreshStories();
  const [caption, setCaption] = useState(story.caption ?? "");
  const [products, setProducts] = useState(story.products);
  const [saving, setSaving] = useState(false);
  const ids = (list: { id: string }[]) => list.map((p) => p.id).join();
  const changed =
    caption.trim() !== (story.caption ?? "") ||
    ids(products) !== ids(story.products);
  const save = () => {
    setSaving(true);
    void editStory(story.id, {
      caption,
      productIds: products.map((p) => p.id),
    }).then(
      // Closes on the story as it now is.
      async () => {
        await refresh();
        onClose();
      },
      (e: Error) => {
        setSaving(false);
        toast.error(errorText(e), { duration: TOAST_MS.error });
      },
    );
  };
  return (
    <StorySheet
      title={t("editStory")}
      swap={swap}
      leaving={leaving}
      onClose={onClose}
      footer={
        <Button
          className="flex-1"
          disabled={!changed}
          loading={saving}
          onClick={save}
        >
          {t("save")}
        </Button>
      }
    >
      <div className="flex flex-col gap-5 pt-1 pb-4">
        <StoryDetails
          caption={caption}
          products={products}
          onChange={(change) => {
            if (change.caption !== undefined) setCaption(change.caption);
            if (change.products) setProducts(change.products);
          }}
        />
      </div>
    </StorySheet>
  );
}

/** Add to highlight: tick existing ones, or name a new one. */
export function HighlightPanel({
  story,
  platform,
  swap,
  leaving,
  onClose,
}: {
  story: Story;
  /** Vendora's own: a highlight with no cover story picked shows its mark,
   * as on the store page. */
  platform: boolean;
  /** Opened from the ⋯ sheet, over its dim. */
  swap?: boolean;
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
  // Ticks change here at once; Done saves the ones that changed (owner,
  // 2026-12-30). Closing otherwise leaves the highlights as they were.
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const has = (h: OwnHighlight) => h.storyIds.includes(story.id);
  const save = () => {
    const changed = list.filter((h) => (picked[h.id] ?? has(h)) !== has(h));
    if (!changed.length) return onClose();
    setSaving(true);
    void Promise.all(
      changed.map((h) =>
        updateHighlight(h.id, {
          storyIds: has(h)
            ? h.storyIds.filter((x) => x !== story.id)
            : [...h.storyIds, story.id],
        }),
      ),
    )
      .then(() => {
        void done();
        onClose();
      }, fail)
      .finally(() => setSaving(false));
  };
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
      swap={swap}
      leaving={leaving}
      onClose={onClose}
      footer={
        <Button className="flex-1" loading={saving} onClick={save}>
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
          const on = picked[h.id] ?? has(h);
          return (
            <label
              key={h.id}
              className="flex min-h-14 cursor-pointer items-center gap-3"
            >
              {/* The store page's circle, smaller (owner, 2026-12-30). */}
              <span className="story-ring size-12" data-state="seen">
                <span className="[container-type:inline-size] relative overflow-hidden rounded-full bg-[#2a2d33]">
                  <HighlightCover
                    image={h.coverImage}
                    story={h.cover}
                    mark={platform && !h.coverId}
                    size={48}
                  />
                </span>
              </span>
              <b className="flex-1 text-sm font-medium">{h.title}</b>
              <input
                type="checkbox"
                className="accent-foreground size-5"
                checked={on}
                onChange={() => setPicked({ ...picked, [h.id]: !on })}
              />
            </label>
          );
        })
      )}
      <div className="flex gap-2 pt-3 pb-1">
        {/* A one-line textarea, like the comment field (no AutoFill bar). */}
        <textarea
          rows={1}
          wrap="off"
          className="bg-muted focus:border-foreground/15 focus:bg-background h-11 min-w-0 flex-1 resize-none overflow-hidden rounded-lg border border-transparent px-4 py-3 text-sm leading-5 transition-colors outline-none"
          aria-label={t("newHighlight")}
          placeholder={t("newHighlight")}
          autoComplete="off"
          enterKeyHint="done"
          maxLength={30}
          value={name}
          onChange={(e) => setName(e.target.value.replace(/\n/g, " "))}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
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
