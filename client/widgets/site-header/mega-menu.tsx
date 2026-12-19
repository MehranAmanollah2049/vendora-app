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
const HOVER_MS = 100;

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
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  const transition = {
    duration: reduce ? 0 : 0.24,
    ease: [0.2, 0.8, 0.2, 1],
  } as const;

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
        className="font-display focus-visible:ring-ring relative flex h-11 items-center gap-[7px] rounded-lg pe-3 text-sm font-bold whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-inset"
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
            initial={{ opacity: 0, y: reduce ? 0 : -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reduce ? 0 : -8 }}
            transition={transition}
            className="bg-popover border-border absolute inset-x-0 top-full border-t shadow-[0_24px_48px_-16px_rgb(15_16_18/.2)]"
          >
            <div className="mx-auto min-h-[440px] max-w-[1320px] px-6">
              <CategoryTree skeleton={<MenuSkeleton />}>
                {(tree) => <Menu tree={tree} onLeave={close} />}
              </CategoryTree>
            </div>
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
                exit={{ opacity: 0 }}
                transition={transition}
                onPointerEnter={(event) => hover.rest(event, close)}
                onPointerLeave={hover.cancel}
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
  "border-border flex w-[248px] shrink-0 flex-col gap-0.5 border-e py-3 pe-3";
const PANEL = "min-w-0 flex-1 pt-5 pb-7 ps-8";
const COLUMNS = "grid grid-cols-3 gap-x-8 gap-y-7 lg:grid-cols-4";

/** Top categories on the start side; the chosen one's subcategories in
 * columns, and its brands. */
function Menu({ tree, onLeave }: { tree: TopCategory[]; onLeave: () => void }) {
  const t = useT();
  const hover = useHoverIntent();
  const [picked, setPicked] = useState<string>();
  const category = tree.find((c) => c.slug === picked) ?? tree[0]!;
  return (
    <Tabs
      orientation="vertical"
      value={category.slug}
      onValueChange={setPicked}
      className="flex min-h-[440px]"
    >
      <TabsList aria-label={t("shell.categories")} className={RAIL}>
        {tree.map(({ slug, shortName, icon }) => (
          <TabsTrigger
            key={slug}
            value={slug}
            onPointerEnter={(event) => hover.rest(event, () => setPicked(slug))}
            onPointerLeave={hover.cancel}
            className="group/tab text-badge-text hover:bg-muted data-active:bg-muted data-active:text-foreground focus-visible:ring-ring relative flex h-11 items-center gap-3 rounded-lg px-2.5 text-start text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset data-active:font-semibold"
          >
            <Ripple />
            <CategoryIcon
              name={icon}
              size={20}
              className="text-muted-foreground group-data-active/tab:text-brand transition-colors duration-200"
            />
            <span className="min-w-0 flex-1 truncate">{shortName}</span>
            <Icon
              icon={ArrowRight01Icon}
              size={16}
              flip
              className="text-brand opacity-0 transition-opacity duration-200 group-data-active/tab:opacity-100"
            />
          </TabsTrigger>
        ))}
      </TabsList>
      <div className={PANEL}>
        <Swap id={category.slug}>
          <TabsContent
            value={category.slug}
            tabIndex={-1}
            className="flex flex-col items-start gap-[18px] outline-none"
          >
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
                <li key={group.slug} className="flex flex-col gap-1">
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
                      className="text-muted-foreground hover:text-link focus-visible:ring-ring rounded-sm py-1 ps-3 text-sm transition-colors duration-200 outline-none focus-visible:ring-2"
                    >
                      {leaf.name}
                    </Link>
                  ))}
                </li>
              ))}
            </ul>
            <div className="border-border mt-2 w-full border-t pt-5 empty:hidden">
              <TopBrands category={category} onLeave={onLeave} />
            </div>
          </TabsContent>
        </Swap>
      </div>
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
