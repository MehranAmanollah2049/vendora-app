"use client";

import { Cancel01Icon, PlusSignIcon } from "@hugeicons/core-free-icons";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import { useState } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { Link, usePathname } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import {
  ask,
  clearTray,
  removeFromTray,
  setTray,
  useAsked,
  useCompareLimit,
  useTray,
  type CompareItem,
} from "~/modules/products/compare-tray";
import { Button, buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Tooltip, TooltipContent, TooltipTrigger } from "~/ui/tooltip";

import { useLeafName } from "./use-leaf-name";

/** Where something else is going on. */
const HIDDEN = ["/compare", "/account", "/cart", "/checkout"];
const SLOT = "size-11 rounded-xl border md:size-13";
const EASE = [0.22, 1, 0.36, 1] as const;

/** What is picked to compare, floating over the shop's pages (PRD §12.4, board
 * `ProductCompareTray`). */
export function CompareTray() {
  const { category, items } = useTray();
  const pathname = usePathname();
  const reduce = useReducedMotion();
  const hidden = HIDDEN.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );
  return (
    <>
      <AnimatePresence>
        {category && !hidden && (
          <Tray
            key="tray"
            slug={category.slug}
            name={category.name}
            items={items}
            seconds={reduce ? 0 : 0.35}
          />
        )}
      </AnimatePresence>
      <StartOver />
    </>
  );
}

function Tray({
  slug,
  name,
  items,
  seconds,
}: {
  slug: string;
  name: string;
  items: CompareItem[];
  seconds: number;
}) {
  const t = useT("compare");
  const limit = useCompareLimit();
  const leaf = useLeafName(slug, name);
  // Another screen's pick can be bigger: a phone compares its first ones.
  const shown = items.slice(0, limit);
  const count = shown.length;
  const label = (
    <span>{t.rich("go", { n: () => <AnimatedNumber value={count} /> })}</span>
  );
  return (
    <motion.div
      data-compare-tray
      role="region"
      aria-label={t("tray")}
      // Off the screen, wherever its bottom is.
      initial={{ y: 200 }}
      animate={{ y: 0 }}
      exit={{ y: 200 }}
      transition={{ duration: seconds, ease: EASE }}
      className="border-border bg-background fixed inset-x-0 bottom-(--tray-bottom) z-30 mx-auto flex w-fit max-w-[calc(100%-32px)] items-center gap-3 rounded-[18px] border p-2.5 shadow-[0_18px_40px_-14px_rgb(15_16_18/.35)] md:ps-4"
    >
      <span className="me-1 flex flex-col gap-0.5 max-md:hidden">
        <strong className="text-sm leading-5 font-semibold">
          {t("title")}
        </strong>
        <span className="text-muted-foreground text-xs whitespace-nowrap">
          {leaf} ·{" "}
          {t.rich("count", {
            count,
            n: () => <AnimatedNumber value={count} />,
          })}
        </span>
      </span>
      <ul className="flex gap-2 md:gap-3">
        {Array.from({ length: limit }, (_, i) => {
          const item = shown[i];
          return (
            <li key={i} className="relative">
              <span
                aria-hidden
                className={`${SLOT} text-off border-rail grid place-items-center border-dashed`}
              >
                <Icon icon={PlusSignIcon} size={16} />
              </span>
              <AnimatePresence initial={false}>
                {item && (
                  <motion.span
                    key={item.id}
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    exit={{ scale: 0 }}
                    transition={{ duration: seconds && 0.2 }}
                    className={`${SLOT} border-border bg-background absolute inset-0`}
                  >
                    {item.image && (
                      <Image
                        src={item.image}
                        alt=""
                        fill
                        sizes="52px"
                        className="object-contain p-1.5"
                      />
                    )}
                    <button
                      type="button"
                      aria-label={t("remove", { title: item.title })}
                      onClick={() => removeFromTray(item.id)}
                      className="bg-foreground text-background hover:bg-primary-hover focus-visible:ring-ring absolute -end-[7px] -top-[7px] grid size-[22px] place-items-center rounded-full transition-colors duration-200 outline-none before:absolute before:-inset-2.5 focus-visible:ring-2 focus-visible:ring-offset-2"
                    >
                      <Icon icon={Cancel01Icon} size={12} />
                    </button>
                  </motion.span>
                )}
              </AnimatePresence>
            </li>
          );
        })}
      </ul>
      {count > 1 ? (
        <Link
          href={`/compare?ids=${shown.map((item) => item.id).join()}`}
          className={buttonVariants({ className: "font-semibold md:ms-1.5" })}
        >
          <Ripple />
          {label}
        </Link>
      ) : (
        <Tooltip>
          <TooltipTrigger
            render={
              <Button disabled className="font-semibold md:ms-1.5">
                {label}
              </Button>
            }
          />
          <TooltipContent>{t("emptyTitle")}</TooltipContent>
        </Tooltip>
      )}
      <Button
        variant="ghost"
        onClick={clearTray}
        className="text-muted-foreground hover:text-foreground -ms-1.5 px-3 max-md:hidden"
      >
        {t("clear")}
      </Button>
      <Button
        variant="icon"
        aria-label={t("clear")}
        onClick={clearTray}
        className="text-muted-foreground -mx-2 md:hidden"
      >
        <Icon icon={Cancel01Icon} size={18} />
      </Button>
    </motion.div>
  );
}

/** Another category's product was picked: only one is compared at a time. */
function StartOver() {
  const t = useT("compare");
  const asked = useAsked();
  const { category } = useTray();
  // The words stay while it closes.
  const [names, setNames] = useState({ from: "", to: "" });
  const from = useLeafName(category?.slug, category?.name ?? "");
  const to = asked?.category?.name;
  if (to && (names.to !== to || names.from !== from)) setNames({ from, to });
  return (
    <ResponsiveDialog
      open={asked !== null}
      onOpenChange={(open) => !open && ask(null)}
    >
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader title={t("replaceTitle")} />
        <ResponsiveDialogBody>
          <p className="text-muted-foreground text-sm leading-[1.55]">
            {t("replaceText", names)}
          </p>
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter confirm>
          <Button
            onClick={() => {
              if (asked) setTray(asked);
              ask(null);
            }}
          >
            {t("replace")}
          </Button>
          <Button variant="secondary" onClick={() => ask(null)}>
            {t("keep")}
          </Button>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
