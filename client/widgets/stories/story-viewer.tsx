"use client";

import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  BookmarkAdd01Icon,
  BubbleChatIcon,
  Cancel01Icon,
  Delete02Icon,
  FastForwardIcon,
  Link01Icon,
  MoreHorizontalIcon,
  PauseIcon,
  PencilEdit02Icon,
  PlayIcon,
  ShoppingBag01Icon,
  ViewIcon,
  VolumeHighIcon,
  VolumeOffIcon,
} from "@hugeicons/core-free-icons";
import { motion, useReducedMotion } from "motion/react";
import { useLocale } from "next-intl";
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";

import { AnimatedNumber } from "~/components/animated-number";
import { Logo } from "~/components/logo";
import { ReactionIcon } from "~/components/reaction-button";
import { PHONE_QUERY, useMediaQuery } from "~/hooks/use-media-query";
import { Link, usePathname } from "~/i18n/navigation";
import { dirOf, type Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatMoney } from "~/lib/money";
import { formatNumber, compact } from "~/lib/numbers";
import { useMe } from "~/modules/auth/queries";
import { withReturnTo } from "~/modules/auth/return-to";
import { useErrorText } from "~/modules/auth/use-error-text";
import { StoryAvatar } from "~/modules/stories/components/story-avatar";
import { StoryFace } from "~/modules/stories/components/story-face";
import {
  deleteStory,
  recordShopClick,
  useLiveStories,
  useMarkSeen,
  useMyStories,
  useOwnHighlights,
  useOwnStories,
  usePrefetchComments,
  useRefreshStories,
  useStoryComments,
  useStoryLike,
} from "~/modules/stories/queries";
import { resumeAt } from "~/modules/stories/order";
import { preloadStory } from "~/modules/stories/preload";
import type { OwnStory, StoryRing } from "~/modules/stories/types";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { HeartIcon } from "~/ui/heart";
import { TOAST_MS } from "~/ui/sonner";
import { Spinner } from "~/ui/spinner";

import {
  CommentsPanel,
  EditPanel,
  HighlightPanel,
  ShopPanel,
  StorySheet,
  ViewersPanel,
  type Panel,
} from "./story-sheets";
import { useAgo } from "./use-ago";

const TURN_MS = 460;
const PHOTO_MS = 7000;
const HOLD_MS = 220;
/** Sound is on at first (owner, 2026-12-30), then stays as the person left it
 * for the visit (PRD §4.26). */
let soundOn = true;

type Cube = {
  to: number;
  idx: number;
  dir: 1 | -1;
  ang: number;
  anim: boolean;
};
type Press = {
  x: number;
  y: number;
  w: number;
  zone: "back" | "middle" | "next";
  /** Holding here plays at 2x. */
  edge: boolean;
  axis: "x" | "y" | null;
  held: boolean;
  dx: number;
  dy: number;
};

/**
 * The story viewer (PRD §4.26, boards `StoryViewer`, `MobileStoryViewer`):
 * full screen on phones, the story alone at 9:16 over a dark page on desktop.
 * `rings` are the stores it steps through, in order; it opens at `start`.
 */
export function StoryViewer({
  rings,
  start,
  fromStart = false,
  onStoreChange,
  onClose,
}: {
  rings: StoryRing[];
  start: number;
  /** Highlights: from the first story, whatever was seen. */
  fromStart?: boolean;
  onStoreChange?: (ring: StoryRing) => void;
  onClose: () => void;
}) {
  const t = useT("stories");
  useLiveStories();
  const locale = useLocale() as Locale;
  const phone = useMediaQuery(PHONE_QUERY) === true;
  const reduce = useReducedMotion() ?? false;
  const pathname = usePathname();
  const ago = useAgo();
  const errorText = useErrorText();
  const { data: me } = useMe();
  const own = useOwnStories().data;
  const mineSeen = useMyStories();
  const markSeen = useMarkSeen();
  const like = useStoryLike();
  const refresh = useRefreshStories();

  const [gone, setGone] = useState<string[]>([]);
  const list = rings
    .map((r) => ({
      ...r,
      stories: r.stories.filter((x) => !gone.includes(x.id)),
    }))
    .filter((r) => r.stories.length);
  const [seenAtOpen] = useState(mineSeen.seen);
  const [at, setAt] = useState(() => ({
    ring: start,
    idx: fromStart ? 0 : resumeAt(rings[start]!, mineSeen.seen),
  }));
  const [closing, setClosing] = useState(false);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(!soundOn);
  // Whose media is loading: a story counts as loading until its own report.
  const [load, setLoad] = useState<{ id: string; on: boolean } | null>(null);
  // The video story whose time is moving: a playing video is loaded only
  // once it really plays (a browser can say "ready" and still wait).
  const [moving, setMoving] = useState<string | null>(null);
  // The video story that has played: its stalls show the spinner at once.
  const [played, setPlayed] = useState<string | null>(null);
  const [hold, setHold] = useState<"pause" | "fast" | null>(null);
  // Dragged down: only whether, so a move re-renders nothing (`dragTo`).
  const [dragging, setDragging] = useState(false);
  const [cube, setCube] = useState<Cube | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  // Opened from the footer's "Add a comment": its field takes focus.
  const [write, setWrite] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [menu, setMenu] = useState(false);
  // "swap": opened from the ⋯ sheet, over its dim.
  const [confirm, setConfirm] = useState<boolean | "swap">(false);
  const [handoff, setHandoff] = useState(false);
  const [chip, setChip] = useState("");

  const ringIdx = Math.min(at.ring, list.length - 1);
  const ring = list[ringIdx];
  const idx = ring ? Math.min(at.idx, ring.stories.length - 1) : 0;
  const story = ring?.stories[idx];
  const mine = !!own && !!ring && own.store.slug === ring.store.slug;
  // Loaded while the seller watches their own story, so "Add to highlight"
  // opens straight into the list.
  useOwnHighlights(mine);
  const prefetchComments = usePrefetchComments();
  const counts: OwnStory | undefined = mine
    ? own.stories.find((x) => x.id === story?.id)
    : undefined;
  const liked = !!story && mineSeen.liked.includes(story.id);
  // Loaded with the story, so the sheet opens straight into the list
  // (CLAUDE.md: data behind a click loads with its trigger).
  useStoryComments(story?.id ?? "", !!story);

  const root = useRef<HTMLDivElement>(null);
  // A phone keyboard covers the screen's bottom (iOS, and Android since
  // Chrome 108, without resizing the page; some browsers resize it): the
  // viewer keeps to the part still seen, so a sheet's input sits right on
  // the keyboard on every device.
  const shown = !!ring && !!story;
  useEffect(() => {
    const vv = window.visualViewport;
    const el = root.current;
    if (!phone || !vv || !el) return;
    // The keyboard is on its way down: iOS reports it only once it's gone.
    let leaving = false;
    let settle: ReturnType<typeof setTimeout> | undefined;
    const fit = () => {
      const kb = window.innerHeight - vv.height > 120;
      if (leaving && kb) return;
      leaving = false;
      clearTimeout(settle);
      el.removeAttribute("data-kb-out");
      // The box stays on the whole screen, so no page shows anywhere, even
      // under iOS 26's clear glass bars over the keyboard; its content keeps
      // to the part the keyboard leaves (stories.css, .sv-main).
      const top = vv.offsetTop;
      el.style.setProperty("--vv-top", `${top}px`);
      el.style.setProperty(
        "--vv-bottom",
        `${Math.max(0, el.clientHeight - top - vv.height)}px`,
      );
      el.toggleAttribute("data-kb", kb);
    };
    // Safari scrolls the page and pans the screen to bring a focused field
    // above the keyboard, as the keyboard comes and as it goes, and the
    // viewer jumps chasing it. A field lifted out of sight for the frame it
    // focuses in gives Safari nothing to scroll to (as React Aria's
    // usePreventScroll), so fit() only follows the keyboard's height. The
    // viewer's text fields are all one-line textareas (story-sheets.tsx).
    const hide = (t: HTMLElement) => {
      t.style.transform = "translateY(-2000px)";
      requestAnimationFrame(() => {
        t.style.transform = "";
      });
    };
    const field = (t: EventTarget | null) =>
      t instanceof HTMLTextAreaElement ? t : null;
    let from = 0;
    const onTouchStart = (e: TouchEvent) => {
      from = e.touches[0]?.clientY ?? 0;
    };
    const onTouchEnd = (e: TouchEvent) => {
      const t = field(e.target);
      const moved = Math.abs((e.changedTouches[0]?.clientY ?? 0) - from) > 10;
      if (!t || t === document.activeElement || moved) return;
      e.preventDefault();
      hide(t);
      t.focus({ preventScroll: true });
    };
    const onFocus = (e: FocusEvent) => {
      const t = field(e.target);
      if (t) hide(t);
      if (leaving) {
        leaving = false;
        fit();
      }
    };
    // Leaving the field sends the keyboard down: the content goes down with
    // it (stories.css, data-kb-out) instead of waiting for iOS's late report
    // and then jumping (owner, 2026-12-30).
    const onBlur = (e: FocusEvent) => {
      if (!field(e.target) || field(e.relatedTarget)) return;
      if (!el.hasAttribute("data-kb")) return;
      leaving = true;
      el.setAttribute("data-kb-out", "");
      el.removeAttribute("data-kb");
      el.style.setProperty("--vv-top", "0px");
      el.style.setProperty("--vv-bottom", "0px");
      // The keyboard stayed after all: fit to it again.
      settle = setTimeout(() => {
        leaving = false;
        fit();
      }, 800);
    };
    // Anything Safari still scrolls the page by goes straight back.
    const page = window.scrollY;
    const onScroll = () => {
      if (window.scrollY !== page) window.scrollTo(0, page);
    };
    fit();
    vv.addEventListener("resize", fit);
    vv.addEventListener("scroll", fit);
    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchend", onTouchEnd, { passive: false });
    el.addEventListener("focusin", onFocus);
    el.addEventListener("focusout", onBlur);
    window.addEventListener("scroll", onScroll);
    return () => {
      vv.removeEventListener("resize", fit);
      vv.removeEventListener("scroll", fit);
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("focusin", onFocus);
      el.removeEventListener("focusout", onBlur);
      clearTimeout(settle);
      el.removeAttribute("data-kb-out");
      window.removeEventListener("scroll", onScroll);
      el.style.removeProperty("--vv-top");
      el.style.removeProperty("--vv-bottom");
      el.removeAttribute("data-kb");
    };
  }, [phone, shown]);
  const bar = useRef<HTMLElement>(null);
  const sw = useRef<HTMLDivElement>(null);
  const rot = useRef<HTMLDivElement>(null);
  // A finger moves the stage and the cube by their styles, not by renders,
  // so a drag costs no React work per move (owner: best performance).
  const liveAng = useRef(0);
  // Each element by itself: an inherited variable would restyle the viewer.
  const turnTo = (ang: number) => {
    liveAng.current = ang;
    const el = rot.current;
    if (!el) return;
    el.style.transform = `translateZ(-50cqw) rotateY(${ang}deg)`;
    const t = Math.abs(ang) / 90;
    for (const shade of el.querySelectorAll<HTMLElement>(".sv-shade")) {
      shade.style.opacity = String((shade.dataset.of ? 1 - t : t) * 0.5);
    }
  };
  const dragTo = (y: number, held: boolean) => {
    const el = sw.current;
    if (!el) return;
    if (held) el.dataset.drag = "";
    else delete el.dataset.drag;
    el.style.transform = y ? `translateY(${y}px) scale(${1 - y / 1800})` : "";
    root.current?.style.setProperty(
      "--a",
      String(y ? Math.max(0.25, 1 - y / 500) : 1),
    );
  };
  // A turn the state asks for (a tap, a release, snapping back); at rest
  // the cube is flat (stories.css).
  useLayoutEffect(() => {
    const el = rot.current;
    if (cube) turnTo(cube.ang);
    else if (el) {
      liveAng.current = 0;
      el.style.transform = "";
      for (const shade of el.querySelectorAll<HTMLElement>(".sv-shade")) {
        shade.style.opacity = "";
      }
    }
  }, [cube]);
  const video = useRef<HTMLVideoElement>(null);
  const progress = useRef(0);
  const frame = useRef({ id: "", time: 0, at: -Infinity });
  const press = useRef<Press | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const playing =
    !!story &&
    !closing &&
    !paused &&
    hold !== "pause" &&
    !panel &&
    !menu &&
    !confirm &&
    !cube &&
    !dragging;
  const loading =
    !!story &&
    (load?.id !== story.id ||
      load.on ||
      (story.kind === "video" && playing && moving !== story.id));

  const close = () => {
    if (closing) return;
    setClosing(true);
    setTimeout(onClose, reduce ? 0 : 200);
  };
  const go = (ring: number, idx: number) => {
    progress.current = 0;
    if (bar.current) bar.current.style.transform = "scaleX(0)";
    setAt({ ring, idx });
    setCube(null);
    setPanel(null);
    setMenu(false);
    setConfirm(false);
  };
  const startOf = (r: number, dir: number) =>
    dir > 0 && !fromStart ? resumeAt(list[r]!, seenAtOpen) : 0;
  /** To the next or previous store: the cube turns to it. */
  const turn = (dir: 1 | -1, from = 0) => {
    const to = ringIdx + dir;
    if (!list[to]) {
      setCube(null);
      if (dir > 0) close();
      else progress.current = 0;
      return;
    }
    const idx = startOf(to, dir);
    if (reduce) return go(to, idx);
    setCube({ to, idx, dir, ang: from, anim: false });
    requestAnimationFrame(() =>
      requestAnimationFrame(() =>
        setCube({ to, idx, dir, ang: -90 * dir, anim: true }),
      ),
    );
    setTimeout(() => go(to, idx), TURN_MS + 40);
  };
  const step = (dir: 1 | -1) => {
    if (!ring || cube) return;
    if (dir > 0 && idx < ring.stories.length - 1) go(ringIdx, idx + 1);
    else if (dir < 0 && idx > 0) go(ringIdx, idx - 1);
    else turn(dir);
  };

  // Once per story: seen, its comments fetched, and the next one loaded
  // while it plays (as Instagram). Effect events, not disabled lint rules,
  // which would keep the React Compiler off this whole viewer.
  const storyId = story?.id;
  const onStory = useEffectEvent(() => {
    if (!ring || !story) return;
    markSeen(story.id);
    prefetchComments(story);
    const after = list[ringIdx + 1];
    void preloadStory(
      ring.stories[idx + 1] ??
        (after && after.stories[startOf(ringIdx + 1, 1)]),
    );
  });
  useEffect(() => {
    onStory();
  }, [storyId]);
  // The URL follows the store; its last story deleted, nothing is left.
  const slug = ring?.store.slug;
  const onRing = useEffectEvent(() => {
    if (ring) onStoreChange?.(ring);
    else onClose();
  });
  useEffect(() => {
    onRing();
  }, [slug]);

  // The page under it stays still (its countdowns too: `useNow`), and focus
  // comes to it.
  useLayoutEffect(() => {
    const html = document.documentElement;
    const before = html.style.overflow;
    // Safari scrolls the page under it to reach a focused field: put it back.
    const scrolled = window.scrollY;
    html.style.overflow = "hidden";
    html.dataset.covered = "";
    root.current?.focus({ preventScroll: true });
    return () => {
      html.style.overflow = before;
      delete html.dataset.covered;
      if (window.scrollY !== scrolled) window.scrollTo(0, scrolled);
    };
  }, []);

  // The clock: photos 5 s, twice as fast while held; a video is its own
  // clock, so the bar fills with it from start to end, waiting while it
  // loads (owner, 2026-12-30). The bar scales, so a frame repaints nothing.
  useEffect(() => {
    if (!playing || !story) return;
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      const v = story.kind === "video" ? video.current : null;
      if (v) {
        // Moving: its time changed in the last 150 ms (or it failed, and
        // the clock below runs instead).
        const f = frame.current;
        if (f.id !== story.id)
          Object.assign(f, { id: story.id, at: -Infinity });
        else if (v.error || v.currentTime !== f.time) f.at = now;
        f.time = v.currentTime;
        const going = now - f.at < 150;
        if (going !== (moving === story.id)) setMoving(going ? story.id : null);
        if (going && played !== story.id) setPlayed(story.id);
      }
      if (v && !v.error) {
        if (v.duration) progress.current = v.currentTime / v.duration;
      } else if (!loading) {
        // A photo's 7 s start once it shows.
        const length =
          story.kind === "video" ? (story.durationMs ?? PHOTO_MS) : PHOTO_MS;
        progress.current += (dt * (hold === "fast" ? 2 : 1)) / length;
      }
      if (bar.current) {
        bar.current.style.transform = `scaleX(${Math.min(1, progress.current)})`;
      }
      if (progress.current >= 1) {
        step(1);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }); // Every render: the progress lives in a ref, so a restart loses nothing.

  // The video plays with the clock.
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    v.playbackRate = hold === "fast" ? 2 : 1;
    if (playing) {
      v.play().catch((error: unknown) => {
        // Videos start with sound (owner, 2026-12-30); a browser that won't
        // play sound yet plays them muted, with the sound button off.
        if (v.muted || (error as Error).name !== "NotAllowedError") return;
        soundOn = false;
        setMuted(true);
        v.muted = true;
        void v.play().catch(() => undefined);
      });
    } else v.pause();
  }, [playing, hold, story?.id]);
  useEffect(() => {
    if (video.current) video.current.currentTime = 0;
  }, [story?.id]);

  if (!ring || !story) return null;

  // From the ⋯ sheet to the next one: it slides away without its dim while
  // the next rises over the same dim, so nothing flashes (owner, 2026-12-30).
  const handOver = (next: () => void) => {
    setHandoff(true);
    next();
    setTimeout(
      () => {
        setMenu(false);
        setHandoff(false);
      },
      reduce ? 0 : 220,
    );
  };
  // Reads no state, so the footer and swipes that call it stay cached by the
  // React Compiler while sheets come and go (owner: best performance).
  const openPanel = (name: Panel, write = false) => {
    setLeaving(false);
    setWrite(write);
    setPanel(name);
  };
  // Sheets, the menu and the confirm leave with their animation.
  const closePanel = () => {
    if (!panel && !menu && !confirm) return;
    setLeaving(true);
    setTimeout(
      () => {
        setPanel(null);
        setMenu(false);
        setConfirm(false);
        setLeaving(false);
      },
      reduce ? 0 : 220,
    );
  };
  const flash = (text: string) => {
    setChip(text);
    setTimeout(() => setChip(""), 1600);
  };
  const copyLink = () => {
    const url = new URL(window.location.href);
    url.searchParams.set("story", ring.store.slug);
    void navigator.clipboard?.writeText(url.toString()).catch(() => undefined);
    flash(t("linkCopied"));
  };
  const toggleLike = () => like(story.id, !liked);
  const remove = () => {
    closePanel();
    const id = story.id;
    void deleteStory(id).then(
      () => {
        setGone((g) => [...g, id]);
        toast.success(t("deleted"));
        void refresh();
      },
      (e: Error) => toast.error(errorText(e), { duration: TOAST_MS.error }),
    );
  };
  const toggleSound = () => {
    soundOn = muted;
    setMuted(!muted);
  };

  // Tap the left 30% for back, the right 30% for next (the middle does
  // nothing). Hold: pause and hide the controls; hold on the right edge: 2x.
  // Drag down closes, up opens the comments, sideways turns the cube. The
  // same in every language (owner, 2026-12-29).
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button > 0 || cube) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    press.current = {
      x: e.clientX,
      y: e.clientY,
      w: r.width,
      zone: x < 0.3 ? "back" : x > 0.7 ? "next" : "middle",
      edge: x > 0.82,
      axis: null,
      held: false,
      dx: 0,
      dy: 0,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    clearTimeout(holdTimer.current);
    holdTimer.current = setTimeout(() => {
      const p = press.current;
      if (p && !p.axis) {
        p.held = true;
        setHold(p.edge ? "fast" : "pause");
      }
    }, HOLD_MS);
  };
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    const p = press.current;
    if (!p) return;
    p.dx = e.clientX - p.x;
    p.dy = e.clientY - p.y;
    if (!p.axis && Math.hypot(p.dx, p.dy) > 12) {
      p.axis = Math.abs(p.dy) > Math.abs(p.dx) ? "y" : "x";
      clearTimeout(holdTimer.current);
      setHold(null);
    }
    if (p.axis === "y") {
      if (!dragging) setDragging(true);
      dragTo(Math.max(0, p.dy), true);
    }
    if (p.axis === "x") {
      const dir = p.dx < 0 ? 1 : -1;
      const to = ringIdx + dir;
      const ang = Math.max(-90, Math.min(90, (p.dx / p.w) * 90));
      if (reduce || !list[to]) {
        if (cube) setCube(null);
      } else if (cube?.to === to && !cube.anim) turnTo(ang);
      else setCube({ to, idx: startOf(to, dir), dir, ang, anim: false });
    }
  };
  const up = () => {
    const p = press.current;
    press.current = null;
    clearTimeout(holdTimer.current);
    if (!p) return;
    if (p.held && !p.axis) return setHold(null);
    if (p.axis === "y") {
      // Closing keeps sliding down from where the finger let go.
      setDragging(false);
      if (p.dy > 110) {
        dragTo(window.innerHeight, false);
        close();
        return;
      }
      dragTo(0, false);
      if (p.dy < -80) openPanel("comments");
      return;
    }
    if (p.axis === "x") {
      if (Math.abs(p.dx) > p.w * 0.2) {
        turn(p.dx < 0 ? 1 : -1, liveAng.current);
      } else if (cube) {
        setCube({ ...cube, ang: 0, anim: true });
        setTimeout(() => setCube(null), TURN_MS);
      }
      return;
    }
    if (p.zone !== "middle") step(p.zone === "back" ? -1 : 1);
  };
  const cancel = () => {
    press.current = null;
    clearTimeout(holdTimer.current);
    setHold(null);
    setDragging(false);
    dragTo(0, false);
    setCube(null);
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      if (panel || menu || confirm) closePanel();
      else close();
      return;
    }
    const typing = (e.target as Element).closest("input, textarea");
    if (typing || panel || confirm) return;
    if (e.key === "ArrowRight") step(1);
    else if (e.key === "ArrowLeft") step(-1);
    else if (e.key === " ") {
      e.preventDefault();
      setPaused((p) => !p);
    } else if (e.key === "m" || e.key === "M") toggleSound();
  };

  const ghost = cube ? list[cube.to] : undefined;
  const firstOfAll = ringIdx === 0 && idx === 0;
  const products = story.products;
  const views = formatNumber(counts?.viewCount ?? 0, locale);

  return createPortal(
    <div
      ref={root}
      className="sv"
      data-phone={phone || undefined}
      data-hold={hold || undefined}
      data-closing={closing || undefined}
      role="dialog"
      aria-modal="true"
      aria-label={t("viewerLabel", { name: ring.store.name })}
      tabIndex={-1}
      onKeyDown={onKey}
      dir={dirOf(locale)}
    >
      <span className="sr-only" aria-live="polite">
        {t("live", {
          n: idx + 1,
          total: ring.stories.length,
          name: ring.store.name,
        })}
      </span>
      {!phone && (
        <div className="sv-top">
          <Logo className="text-white" />
          <button
            type="button"
            className="sv-ib"
            aria-label={t("close")}
            onClick={close}
          >
            <Icon icon={Cancel01Icon} size={24} />
          </button>
        </div>
      )}
      <div className="sv-main">
        {!phone && (
          <button
            type="button"
            className="sv-nav"
            data-off={firstOfAll || undefined}
            aria-label={t("previous")}
            onClick={() => step(-1)}
          >
            <Icon icon={ArrowLeft01Icon} size={18} />
          </button>
        )}
        <div ref={sw} className="sv-sw">
          <div className="sv-cube">
            <div
              ref={rot}
              className="sv-rot"
              data-turning={cube ? "" : undefined}
              data-anim={cube?.anim || undefined}
            >
              {ghost && cube && (
                <div
                  className="sv-face"
                  aria-hidden
                  style={{
                    transform: `rotateY(${90 * cube.dir}deg) translateZ(50cqw)`,
                  }}
                >
                  <div className="sv-stage">
                    <StoryFace story={ghost.stories[cube.idx]!} />
                    <span className="sv-scrim" data-at="top" />
                    <span className="sv-scrim" data-at="bottom" />
                    <Bars count={ghost.stories.length} done={cube.idx} />
                    <div className="sv-head">
                      <span className="sv-who">
                        <StoryAvatar
                          className="sv-av"
                          name={ghost.store.name}
                          image={ghost.store.logo}
                          isPlatform={ghost.store.isPlatform}
                          size={32}
                        />
                        <span className="sv-name">{ghost.store.name}</span>
                      </span>
                    </div>
                  </div>
                  <span className="sv-shade" data-of="next" />
                </div>
              )}
              <div
                className="sv-face"
                style={cube ? { transform: "translateZ(50cqw)" } : undefined}
              >
                <div className="sv-stage">
                  <StoryFace
                    story={story}
                    muted={muted}
                    videoRef={video}
                    onLoading={(on) => setLoad({ id: story.id, on })}
                  />
                  <span className="sv-scrim" data-at="top" />
                  <span className="sv-scrim" data-at="bottom" />
                  <div
                    className="sv-tap"
                    aria-hidden
                    onPointerDown={down}
                    onPointerMove={move}
                    onPointerUp={up}
                    onPointerCancel={cancel}
                    onContextMenu={(e) => e.preventDefault()}
                  />
                  <Bars
                    count={ring.stories.length}
                    done={idx}
                    current={bar}
                    className="sv-ui"
                  />
                  <div className="sv-head sv-ui">
                    <Link
                      href={`/stores/${ring.store.slug}`}
                      className="sv-who"
                    >
                      <StoryAvatar
                        className="sv-av"
                        name={ring.store.name}
                        image={ring.store.logo}
                        isPlatform={ring.store.isPlatform}
                        size={32}
                      />
                      <span className="sv-name">{ring.store.name}</span>
                    </Link>
                    <span className="sv-age">{ago(story.createdAt)}</span>
                    <span className="flex-1" />
                    {loading && (
                      <span
                        className="sv-load"
                        data-now={played === story.id || undefined}
                        role="status"
                        aria-label={t("loading")}
                      >
                        <Spinner size={18} />
                      </span>
                    )}
                    {story.kind === "video" && (
                      <button
                        type="button"
                        className="sv-ib"
                        aria-label={t(muted ? "soundOn" : "soundOff")}
                        onClick={toggleSound}
                      >
                        <Icon icon={muted ? VolumeOffIcon : VolumeHighIcon} />
                      </button>
                    )}
                    <button
                      type="button"
                      className="sv-ib"
                      aria-label={t(paused ? "play" : "pause")}
                      onClick={() => setPaused(!paused)}
                    >
                      <Icon icon={paused ? PlayIcon : PauseIcon} />
                    </button>
                    {mine && (
                      <button
                        type="button"
                        className="sv-ib"
                        aria-label={t("options")}
                        aria-haspopup="menu"
                        aria-expanded={menu}
                        onClick={() => setMenu(!menu)}
                      >
                        <Icon icon={MoreHorizontalIcon} />
                      </button>
                    )}
                    {phone && (
                      <button
                        type="button"
                        className="sv-ib"
                        aria-label={t("close")}
                        onClick={close}
                      >
                        <Icon icon={Cancel01Icon} />
                      </button>
                    )}
                  </div>
                  {/* A drawn story lays its caption out under the price. */}
                  {story.caption && !story.style && (
                    <p
                      className="sv-caption sv-ui"
                      data-low={products.length === 0 || undefined}
                    >
                      {story.caption}
                    </p>
                  )}
                  {/* Its lane ends at the bottom bar: Shop rises out from behind
                   the bar, never over it (owner). */}
                  <div className="sv-shop-lane">
                    {/* Each story's Shop rises from behind the bar; the last
                     story's leaves at once, so a new story never shows the
                     old one first (owner, 2026-12-30). A whole transform, so
                     the browser runs it off the main thread. */}
                    {products.length > 0 && (
                      <motion.div
                        key={story.id}
                        className="sv-shop-slot"
                        initial={{ transform: "translateY(60px)" }}
                        animate={{
                          transform: "translateY(0px)",
                          transition: reduce
                            ? { duration: 0 }
                            : {
                                delay: 0.25,
                                duration: 0.5,
                                ease: [0.22, 1, 0.36, 1],
                              },
                        }}
                      >
                        {products.length === 1 ? (
                          <Link
                            className="sv-shop sv-ui"
                            href={`/p/${products[0]!.id}/${products[0]!.slug}`}
                            onClick={() => recordShopClick(story.id)}
                          >
                            <Icon icon={ShoppingBag01Icon} size={18} />
                            {t("shop")}
                            <small>
                              {formatMoney(products[0]!.price, locale)}
                            </small>
                          </Link>
                        ) : (
                          <button
                            type="button"
                            className="sv-shop sv-ui"
                            aria-haspopup="dialog"
                            onClick={() => {
                              recordShopClick(story.id);
                              openPanel("shop");
                            }}
                          >
                            <Icon icon={ShoppingBag01Icon} size={18} />
                            {t("shop")}
                            <small>
                              {t("products", { count: products.length })}
                            </small>
                          </button>
                        )}
                      </motion.div>
                    )}
                  </div>
                  {hold === "fast" && (
                    <span className="sv-chip" data-at="top" aria-hidden>
                      <Icon icon={FastForwardIcon} size={14} />
                      {t("fast")}
                    </span>
                  )}
                  {chip && (
                    <span className="sv-chip" data-at="bottom" role="status">
                      {chip}
                    </span>
                  )}
                  {phone && (
                    <>
                      <button
                        type="button"
                        className="sr-only"
                        onClick={() => step(-1)}
                      >
                        {t("previous")}
                      </button>
                      <button
                        type="button"
                        className="sr-only"
                        onClick={() => step(1)}
                      >
                        {t("next")}
                      </button>
                    </>
                  )}
                </div>
                <div className="sv-foot sv-ui">
                  {mine ? (
                    <div className="sv-own">
                      <button
                        type="button"
                        className="sv-stat"
                        aria-label={t("seenBy", {
                          count: counts?.viewCount ?? 0,
                        })}
                        onClick={() => openPanel("viewers")}
                      >
                        <Icon icon={ViewIcon} size={18} />
                        <Count value={counts?.viewCount ?? 0} />
                      </button>
                      <span className="sv-stat" data-static>
                        <Icon icon={HeartIcon} size={18} />
                        <Count value={counts?.likeCount ?? 0} />
                        <span className="sr-only">{t("likes")}</span>
                      </span>
                      <button
                        type="button"
                        className="sv-stat"
                        aria-label={t("commentsCount", {
                          count: story.commentCount,
                        })}
                        onClick={() => openPanel("comments")}
                      >
                        <Icon icon={BubbleChatIcon} size={18} />
                        <Count value={story.commentCount} />
                      </button>
                      {products.length > 0 && (
                        <span className="sv-stat" data-static>
                          <Icon icon={ShoppingBag01Icon} size={18} />
                          <Count value={counts?.clickCount ?? 0} />
                          <span className="sr-only">{t("shopTaps")}</span>
                        </span>
                      )}
                    </div>
                  ) : (
                    <>
                      {/* Everyone reads the comments; writing needs sign-in. */}
                      <button
                        type="button"
                        className="sv-field"
                        onClick={() => openPanel("comments", true)}
                      >
                        <span>{t("addComment")}</span>
                      </button>
                      {me ? (
                        <button
                          type="button"
                          className="sv-ib"
                          aria-pressed={liked}
                          aria-label={t(liked ? "unlike" : "like")}
                          onClick={toggleLike}
                        >
                          <ReactionIcon kind="save" on={liked} size={24} />
                        </button>
                      ) : (
                        <Link
                          className="sv-ib"
                          aria-label={t("signInToLike")}
                          href={withReturnTo("/login", pathname)}
                        >
                          <Icon icon={HeartIcon} size={24} />
                        </Link>
                      )}
                      <button
                        type="button"
                        className="sv-ib"
                        aria-label={t("commentsCount", {
                          count: story.commentCount,
                        })}
                        onClick={() => openPanel("comments")}
                      >
                        <Icon icon={BubbleChatIcon} size={24} />
                        {/* 0 too, so the count never pops in (owner). */}
                        <small>
                          <Count value={story.commentCount} />
                        </small>
                      </button>
                      <button
                        type="button"
                        className="sv-ib"
                        aria-label={t("copyLink")}
                        onClick={copyLink}
                      >
                        <Icon icon={Link01Icon} size={24} />
                      </button>
                    </>
                  )}
                </div>
                <span className="sv-shade" />
              </div>
            </div>
          </div>
          {menu && (
            // The comments' sheet, sized to its rows (owner, 2026-12-30).
            <StorySheet
              title={t("options")}
              fit
              under={handoff}
              leaving={leaving || handoff}
              onClose={closePanel}
            >
              <div role="menu" aria-label={t("options")} className="sv-actions">
                {/* Any live one, not from a highlight (owner, 2026-12-30). */}
                {!fromStart && (
                  <button
                    type="button"
                    role="menuitem"
                    className="sv-mi"
                    onClick={() => handOver(() => openPanel("edit"))}
                  >
                    <Icon icon={PencilEdit02Icon} />
                    {t("edit")}
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  className="sv-mi"
                  onClick={() => handOver(() => openPanel("highlight"))}
                >
                  <Icon icon={BookmarkAdd01Icon} />
                  {t("addToHighlight")}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="sv-mi"
                  data-danger
                  onClick={() => handOver(() => setConfirm("swap"))}
                >
                  <Icon icon={Delete02Icon} />
                  {t("delete")}
                </button>
              </div>
            </StorySheet>
          )}
          {confirm && (
            <>
              <div
                className="sv-backdrop z-7"
                data-swap={confirm === "swap" || undefined}
                data-out={leaving || undefined}
                onClick={closePanel}
              />
              <div className="sv-clip">
                <div
                  className="sv-confirm"
                  data-out={leaving || undefined}
                  role="alertdialog"
                  aria-modal="true"
                  aria-labelledby="sv-confirm-title"
                  aria-describedby="sv-confirm-text"
                >
                  <h2
                    id="sv-confirm-title"
                    className="font-display m-0 text-[17px] font-bold"
                  >
                    {t("deleteTitle")}
                  </h2>
                  <p
                    id="sv-confirm-text"
                    className="text-muted-foreground m-0 mb-2 text-sm leading-normal"
                  >
                    {t("deleteText")}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <Button variant="secondary" onClick={closePanel}>
                      {t("cancel")}
                    </Button>
                    <Button variant="destructive" onClick={remove}>
                      {t("deleteConfirm")}
                    </Button>
                  </div>
                </div>
              </div>
            </>
          )}
          {panel === "comments" && (
            <CommentsPanel
              story={story}
              write={write}
              leaving={leaving}
              onClose={closePanel}
            />
          )}
          {panel === "shop" && (
            <ShopPanel story={story} leaving={leaving} onClose={closePanel} />
          )}
          {panel === "viewers" && (
            <ViewersPanel
              storyId={story.id}
              views={views}
              leaving={leaving}
              onClose={closePanel}
            />
          )}
          {panel === "edit" && (
            <EditPanel
              story={story}
              swap={handoff}
              leaving={leaving}
              onClose={closePanel}
            />
          )}
          {panel === "highlight" && (
            <HighlightPanel
              story={story}
              platform={ring.store.isPlatform}
              swap={handoff}
              leaving={leaving}
              onClose={closePanel}
            />
          )}
        </div>
        {!phone && (
          <button
            type="button"
            className="sv-nav"
            aria-label={t("next")}
            onClick={() => step(1)}
          >
            <Icon icon={ArrowRight01Icon} size={18} />
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}

function Bars({
  count,
  done,
  current,
  className,
}: {
  count: number;
  /** Stories before this one are full. */
  done: number;
  current?: React.Ref<HTMLElement>;
  className?: string;
}) {
  return (
    <div className={`sv-bars ${className ?? ""}`} aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <span key={i}>
          <i
            ref={i === done ? current : undefined}
            style={{ transform: `scaleX(${i < done ? 1 : 0})` }}
          />
        </span>
      ))}
    </div>
  );
}

/** A count under the story. Only the number goes in, so a viewer render that
 * leaves it alone (a sheet opening) skips its rolling digits and the layout
 * reads they make (owner: best performance). */
function Count({ value }: { value: number }) {
  return <AnimatedNumber value={value} options={compact(value, 1000)} />;
}
