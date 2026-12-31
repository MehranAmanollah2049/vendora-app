"use client";

import {
  GridViewIcon,
  Home01Icon,
  ShoppingBag02Icon,
  ShoppingCart01Icon,
  UserIcon,
} from "@hugeicons/core-free-icons";

import { Link, usePathname } from "~/i18n/navigation";
import { useScrolledDown } from "~/hooks/use-scrolled-down";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { CartBadge } from "~/modules/cart/components/cart-badge";
import { badgeCount, useCart } from "~/modules/cart/queries";
import { Icon, type IconSvgElement } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";

import { stepsBack } from "./back-button";
import { useTabsInactive } from "./no-active-tab";

type Shape = IconSvgElement[number];

/** Hugeicons free has no solid set (PRD §14.4): the filled look is the icon
 * with its outer shapes filled and its inner details drawn in white. */
function filled(
  icon: IconSvgElement,
  shapes: readonly Shape[],
  details: readonly Shape[] = [],
): IconSvgElement {
  return [
    ...shapes.map(([tag, attrs], i): Shape => [
      tag,
      { ...attrs, className: "fill-current", key: `fill-${i}` },
    ]),
    ...icon,
    ...details.map(([tag, attrs], i): Shape => [
      tag,
      { ...attrs, className: "stroke-white", key: `detail-${i}` },
    ]),
  ];
}

const line = (d: string): Shape => ["path", { d, strokeLinecap: "round" }];

/** The cart's body, closed along its top edge so it can be filled. */
const CART_BODY = line(
  "M5.5 6H19.25C19.9478 6 20.2967 6 20.5806 6.08612C21.2198 6.28002 21.72 6.78023 21.9139 7.41943C22 7.70333 22 8.05222 22 8.75C22 10.8433 22 11.89 21.7416 12.7417C21.1599 14.6593 19.6593 16.1599 17.7417 16.7416C16.89 17 15.8373 17 13.7317 17C11.7267 17 10.7241 17 9.89648 16.757C8.08229 16.2244 6.62531 14.8677 5.96476 13.0961C5.66342 12.2879 5.5924 11.2936 5.45035 9.30496L5.2 5.79Z",
);

const TABS = [
  {
    key: "home",
    href: "/",
    icon: Home01Icon,
    on: filled(Home01Icon, Home01Icon, [line("M12 15.5V18")]),
  },
  {
    key: "categories",
    href: "/categories",
    icon: GridViewIcon,
    on: filled(GridViewIcon, GridViewIcon),
  },
  {
    key: "cart",
    href: "/cart",
    icon: ShoppingCart01Icon,
    on: filled(
      ShoppingCart01Icon,
      [...ShoppingCart01Icon.slice(0, 2), CART_BODY],
      ShoppingCart01Icon.slice(3),
    ),
  },
  {
    key: "products",
    href: "/products",
    icon: ShoppingBag02Icon,
    on: filled(
      ShoppingBag02Icon,
      ShoppingBag02Icon.slice(1, 2),
      ShoppingBag02Icon.slice(3),
    ),
  },
  {
    key: "account",
    href: "/account",
    icon: UserIcon,
    on: filled(UserIcon, UserIcon),
  },
] as const;

/** The phones' floating glass tab bar (PRD §14.4, board `MobileHome`). While
 * scrolling down it shrinks to a slim icon pill (narrower, lower, labels
 * gone), as Foodzy's; scrolling up or reaching the page end restores it.
 * Slim, the active pill sits 10px from the bar's edges and its neighbours:
 * 5px padding plus 5px each side of the pill. Its shadow fades out within
 * the 16px under it: iOS Safari cuts fixed elements at the viewport's
 * bottom while drawing the page on under its toolbar, which made a line. */
export function TabBar() {
  const t = useT("shell");
  const down = useScrolledDown(54, true);
  const pathname = usePathname();
  const inactive = useTabsInactive();
  const count = badgeCount(useCart().cart);
  return (
    <nav
      data-tab-bar
      data-down={down || undefined}
      aria-label={t("tabs")}
      className="bg-background/88 group/tabs fixed inset-x-4 bottom-[calc(16px+env(safe-area-inset-bottom))] z-40 grid h-17 grid-cols-5 rounded-3xl border border-black/6 px-1 shadow-[0_1px_2px_rgb(15_16_18/.04),0_4px_12px_-4px_rgb(15_16_18/.14)] backdrop-blur-[20px] backdrop-saturate-[1.8] transition-[left,right,height,padding] duration-350 ease-[cubic-bezier(0.4,0,0.2,1)] data-down:inset-x-14 data-down:h-13.5 data-down:px-1.25 motion-reduce:transition-none md:hidden"
    >
      {TABS.map(({ key, href, icon, on }) => {
        const active =
          !inactive &&
          (href === "/"
            ? pathname === "/"
            : pathname === href || pathname.startsWith(`${href}/`));
        return (
          <Link
            key={key}
            href={href}
            aria-current={active ? "page" : undefined}
            onClick={(event) => {
              if (active || event.metaKey || event.ctrlKey || event.shiftKey)
                return;
              // A tab already behind in history is gone back to, as native
              // tab bars do: it slides back and keeps its scroll.
              const steps = stepsBack((path) => path === href);
              if (!steps) return;
              event.preventDefault();
              window.history.go(-steps);
            }}
            aria-label={
              key === "cart" && count > 0 ? t("cartWith", { count }) : undefined
            }
            className="focus-visible:ring-ring relative flex min-w-0 flex-col items-center justify-center rounded-[20px] outline-none [-webkit-tap-highlight-color:transparent] focus-visible:ring-2 focus-visible:ring-inset"
          >
            <Ripple />
            <span
              className={cn(
                "relative grid h-8 w-14 place-items-center [transition:color_.3s,width_.35s_cubic-bezier(.4,0,.2,1)] *:[grid-area:1/1] group-data-down/tabs:w-[calc(100%-10px)] motion-reduce:transition-none motion-reduce:**:transition-none",
                active ? "text-brand" : "text-muted-foreground",
              )}
            >
              <span
                className={cn(
                  "bg-brand-soft size-full rounded-full transition-[scale,opacity] duration-350 ease-[cubic-bezier(.2,.8,.2,1)]",
                  !active && "scale-x-50 opacity-0",
                )}
              />
              <Icon
                icon={icon}
                size={22}
                className={cn(
                  "relative transition-opacity duration-300",
                  active && "opacity-0",
                )}
              />
              <Icon
                icon={on}
                size={22}
                className={cn(
                  "relative transition-opacity duration-300",
                  !active && "opacity-0",
                )}
              />
              {key === "cart" && <CartBadge className="end-2 top-0" />}
            </span>
            <span
              className={cn(
                "mt-1 max-h-[11px] max-w-full truncate text-[11px] leading-none font-medium [transition:color_.3s,max-height_.3s_cubic-bezier(.4,0,.2,1),margin_.3s_cubic-bezier(.4,0,.2,1),opacity_.2s] group-data-down/tabs:mt-0 group-data-down/tabs:max-h-0 group-data-down/tabs:opacity-0 motion-reduce:transition-none",
                active ? "text-link" : "text-faint",
              )}
            >
              {t(key)}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
