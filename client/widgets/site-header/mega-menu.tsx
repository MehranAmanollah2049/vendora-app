"use client";

import { ArrowRight01Icon, Menu01Icon } from "@hugeicons/core-free-icons";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { createPortal } from "react-dom";

import { Swap } from "~/components/swap";
import { useHydrated } from "~/hooks/use-hydrated";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { CategoryIcon } from "~/modules/categories/components/category-icon";
import { CategoryTree } from "~/modules/categories/components/category-tree";
import { TopBrands } from "~/modules/categories/components/top-brands";
import { useCategories } from "~/modules/categories/queries";
import type { TopCategory } from "~/modules/categories/types";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/ui/tabs";

/** Rest this long on something before it reacts, so crossing it on the way
 * elsewhere does nothing. */
const HOVER_MS = 80;
/** Longer on the way out: the pointer may cut a corner to the panel. */
const LEAVE_MS = 150;

// Starts gently and settles slowly: nothing snaps open.
const EASE = [0.4, 0.1, 0.1, 1] as const;
// Leaves at once and is gone: no slow end.
const EASE_OUT = [0.4, 0, 0.6, 1] as const;
/** Rolled up to nothing, and open with room for the shadow. One unit: from px
 * to % most of the time passed outside the panel. */
const ROLLED_UP = "inset(0% 0% 100% 0%)";
const UNROLLED = "inset(0% 0% -20% 0%)";
/** As `transform`, not `y`: the browser then runs it off the main thread. */
const shift = (px: number) => `translateY(${px}px)`;

/** Runs an action when a mouse rests on an element; touch never hovers. */
function useHoverIntent() {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return {
    rest: (event: ReactPointerEvent, action: () => void) => {
      if (event.pointerType !== "mouse") return;
      clearTimeout(timer.current);
      timer.current = setTimeout(action, HOVER_MS);
    },
    cancel: () => clearTimeout(timer.current),
  };
}

/** "Categories" in the header and the full-width panel it opens (PRD §4.21,
 * §12.1, board `HeaderMegaMenu`). The panel is placed against the header. */
export function MegaMenu() {
  const t = useT("shell");
  const id = useId();
  const reduce = useReducedMotion();
  const hover = useHoverIntent();
  const hydrated = useHydrated();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const hoveredAt = useRef(0);
  // Loaded with the button, so the panel opens straight into the list.
  useCategories();
  const close = () => setOpen(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (root.current?.contains(document.activeElement)) {
        trigger.current?.focus();
      }
      setOpen(false);
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    // Resting anywhere else closes it, the rest of the header too.
    let leaving: ReturnType<typeof setTimeout> | undefined;
    const onPointerOver = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const inside = root.current?.contains(event.target as Node);
      if (inside) {
        clearTimeout(leaving);
        leaving = undefined;
      } else {
        leaving ??= setTimeout(() => setOpen(false), LEAVE_MS);
      }
    };
    document.addEventListener("pointerover", onPointerOver);
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      clearTimeout(leaving);
      document.removeEventListener("pointerover", onPointerOver);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  const enter = { duration: reduce ? 0 : 0.6, ease: EASE };
  const leave = { duration: reduce ? 0 : 0.22, ease: EASE_OUT };

  return (
    <div
      ref={root}
      className="contents"
      // Tabbing out of the panel closes it.
      onBlur={(event) => {
        const to = event.relatedTarget;
        if (to && !event.currentTarget.contains(to)) close();
      }}
    >
      <button
        ref={trigger}
        type="button"
        disabled={!hydrated}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onPointerEnter={(event) =>
          hover.rest(event, () => {
            hoveredAt.current = Date.now();
            setOpen(true);
          })
        }
        onPointerLeave={hover.cancel}
        onClick={() => {
          hover.cancel();
          // The hover has just opened it: this click means the same.
          if (Date.now() - hoveredAt.current < 400) return;
          setOpen(!open);
        }}
        className="font-display focus-visible:ring-ring relative flex h-11 items-center gap-[7px] rounded-lg pe-3 text-sm font-bold whitespace-nowrap transition-opacity duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Ripple className="inset-y-1 -start-2" />
        <Icon icon={Menu01Icon} size={18} />
        {t("categories")}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            key="panel"
            id={id}
            // Unrolls from under the header.
            initial={{ clipPath: ROLLED_UP }}
            animate={{ clipPath: UNROLLED }}
            exit={{ clipPath: ROLLED_UP, transition: leave }}
            transition={enter}
            className="bg-popover border-border absolute inset-x-0 top-full border-t shadow-[0_24px_48px_-16px_rgb(15_16_18/.2)]"
          >
            <motion.div
              initial={{ transform: shift(reduce ? 0 : -32) }}
              animate={{ transform: shift(0) }}
              exit={{
                transform: shift(reduce ? 0 : -32),
                transition: leave,
              }}
              transition={enter}
              className="mx-auto min-h-[440px] max-w-[1320px] px-6"
            >
              <CategoryTree skeleton={<MenuSkeleton />}>
                {(tree) => <Menu tree={tree} onLeave={close} />}
              </CategoryTree>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Outside the header, which stays bright above it. */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                key="dim"
                aria-hidden
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, transition: leave }}
                transition={enter}
                className="bg-foreground/35 fixed inset-0 z-10 max-md:hidden"
              />
            )}
          </AnimatePresence>,
          document.body,
        )}
    </div>
  );
}

const RAIL =
  "border-border relative isolate flex w-[248px] shrink-0 flex-col gap-0.5 border-e py-3 pe-3";
const PANEL = "min-w-0 flex-1 pt-5 pb-7 ps-8";
const COLUMNS = "grid grid-cols-3 gap-x-8 gap-y-7 lg:grid-cols-4";

/** Top categories on the start side; the chosen one's subcategories in
 * columns, and its brands. */
function Menu({ tree, onLeave }: { tree: TopCategory[]; onLeave: () => void }) {
  const t = useT();
  const hover = useHoverIntent();
  const reduce = useReducedMotion();
  const [picked, setPicked] = useState<string>();
  // The row under the mouse lights up at once; its content waits for a rest.
  const [pointed, setPointed] = useState<string>();
  const category = tree.find((c) => c.slug === picked) ?? tree[0]!;
  const lit = pointed ?? category.slug;
  return (
    <Tabs
      orientation="vertical"
      value={category.slug}
      onValueChange={(slug: string) => {
        setPicked(slug);
        setPointed(undefined);
      }}
      className="flex min-h-[440px]"
    >
      <TabsList
        aria-label={t("shell.categories")}
        onPointerLeave={() => setPointed(undefined)}
        className={RAIL}
      >
        {/* One highlight behind the rows, moved by whole rows (44px and the
            2px gap), so it never blinks and turns back mid-way smoothly. */}
        <span
          aria-hidden
          style={{
            transform: `translateY(${tree.findIndex((c) => c.slug === lit) * 46}px)`,
          }}
          className="bg-muted absolute start-0 end-3 top-3 -z-10 h-11 rounded-lg transition-transform duration-200 ease-out motion-reduce:transition-none"
        />
        {tree.map(({ slug, shortName, icon }) => (
          <TabsTrigger
            key={slug}
            value={slug}
            data-lit={slug === lit || undefined}
            onPointerEnter={(event) => {
              if (event.pointerType === "mouse") setPointed(slug);
              hover.rest(event, () => setPicked(slug));
            }}
            onPointerLeave={hover.cancel}
            className="group/tab text-muted-foreground data-lit:text-foreground focus-visible:ring-ring relative flex h-11 items-center gap-3 rounded-lg px-2.5 text-start text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset"
          >
            <Ripple />
            <CategoryIcon
              name={icon}
              size={20}
              className="text-muted-foreground group-data-lit/tab:text-brand transition-colors duration-200"
            />
            <span className="min-w-0 flex-1 truncate">{shortName}</span>
            <Icon
              icon={ArrowRight01Icon}
              size={16}
              flip
              className="text-brand opacity-0 transition-opacity duration-200 group-data-lit/tab:opacity-100"
            />
          </TabsTrigger>
        ))}
      </TabsList>
      {/* One panel for every tab, so its height can glide. */}
      <TabsContent
        value={category.slug}
        tabIndex={-1}
        className={`${PANEL} outline-none`}
      >
        <Swap id={category.slug}>
          <div className="flex flex-col items-start gap-[18px]">
            <Link
              href={`/categories/${category.slug}`}
              onClick={onLeave}
              className="group text-link hover:text-link-hover focus-visible:ring-ring inline-flex items-center gap-0.5 rounded-sm text-sm font-semibold transition-colors duration-200 outline-none focus-visible:ring-2"
            >
              {t("categories.allIn", { name: category.shortName })}
              <Icon
                icon={ArrowRight01Icon}
                size={16}
                flip
                className="transition-transform duration-300 group-hover:translate-x-[3px] rtl:group-hover:-translate-x-[3px]"
              />
            </Link>
            <ul className={`${COLUMNS} w-full`}>
              {category.children.map((group) => (
                <motion.li
                  key={group.slug}
                  initial={{ transform: shift(reduce ? 0 : 12) }}
                  animate={{ transform: shift(0) }}
                  transition={{
                    duration: reduce ? 0 : 0.3,
                    ease: EASE,
                  }}
                  className="flex flex-col gap-1"
                >
                  <Link
                    href={`/categories/${group.slug}`}
                    onClick={onLeave}
                    className="border-brand hover:text-link focus-visible:ring-ring mb-1 flex items-center gap-1 border-s-2 ps-2.5 text-sm font-semibold transition-colors duration-200 outline-none focus-visible:ring-2"
                  >
                    {group.name}
                    <Icon icon={ArrowRight01Icon} size={14} flip />
                  </Link>
                  {group.children.map((leaf) => (
                    <Link
                      key={leaf.slug}
                      href={`/categories/${leaf.slug}`}
                      onClick={onLeave}
                      className="text-muted-foreground hover:text-foreground focus-visible:ring-ring rounded-sm py-1 ps-3 text-sm transition-colors duration-200 outline-none focus-visible:ring-2"
                    >
                      {leaf.name}
                    </Link>
                  ))}
                </motion.li>
              ))}
            </ul>
            <div className="border-border mt-2 w-full border-t pt-5 empty:hidden">
              <TopBrands category={category} onLeave={onLeave} />
            </div>
          </div>
        </Swap>
      </TabsContent>
    </Tabs>
  );
}

function MenuSkeleton() {
  return (
    <div className="flex min-h-[440px]">
      <div className={RAIL}>
        {Array.from({ length: 7 }, (_, i) => (
          <Skeleton key={i} className="h-11 rounded-lg" />
        ))}
      </div>
      <div className={PANEL}>
        <Skeleton className="mb-[18px] h-5 w-44" />
        <div className={COLUMNS}>
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="flex flex-col gap-3">
              <Skeleton className="h-5 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
