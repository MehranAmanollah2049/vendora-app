import {
  Book02Icon,
  Camera01Icon,
  CheckmarkBadge01Icon,
  Coffee01Icon,
  DeliveryTruck01Icon,
  GameController03Icon,
  HeadphonesIcon,
  LaptopIcon,
  ShoppingBag02Icon,
  SmartPhone01Icon,
  SmartWatch01Icon,
  Sofa01Icon,
  Speaker01Icon,
  TShirtIcon,
  Wallet01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useLocale } from "next-intl";

import { Logo } from "~/components/logo";
import { Link } from "~/i18n/navigation";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatNumber } from "~/lib/numbers";
import { cn } from "~/lib/utils";
import { Icon } from "~/ui/icon";

// The approved tile wall (PRD §12.9): drawn products with fixed prices.
// Static on purpose: never real photos or API data. [icon, hue, USD, % off]
const TILES = [
  [SmartPhone01Icon, "#C9A27E", 1049, 13],
  [HeadphonesIcon, "#2C3E5A", 298, 25],
  [SmartWatch01Icon, "#3C3F44", 329, 18],
  [LaptopIcon, "#2F3A4C", 899, 18],
  [Camera01Icon, "#1E1F22", 679, 15],
  [GameController03Icon, "#9E1B2A", 54, 27],
  [Speaker01Icon, "#1D4ED8", 99, 23],
  [ShoppingBag02Icon, "#D61F3A", 64, 0],
  [Coffee01Icon, "#7A4A2A", 39, 20],
  [Book02Icon, "#2F5BD3", 18, 0],
  [Sofa01Icon, "#8A8D91", 549, 12],
  [TShirtIcon, "#E8891A", 24, 30],
] as const;

/** Column 1 up in 48s, column 2 down in 56s, column 3 up in 64s. */
const COLUMNS = [
  "animate-[wall-up_48s_linear_infinite]",
  "animate-[wall-up_56s_linear_infinite_reverse]",
  "animate-[wall-up_64s_linear_infinite]",
];

const PERKS = [
  [DeliveryTruck01Icon, "tracking"],
  [Wallet01Icon, "refunds"],
  [CheckmarkBadge01Icon, "reviewed"],
] as const;

function Tile({ tile }: { tile: (typeof TILES)[number] }) {
  const locale = useLocale() as Locale;
  const [icon, hue, price, off] = tile;
  return (
    <div className="flex aspect-5/6 shrink-0 flex-col rounded-[22px] bg-white p-3 shadow-[0_18px_40px_-18px_rgb(80_6_18/.55)]">
      <span className="grid min-h-0 flex-1 place-items-center">
        <HugeiconsIcon
          icon={icon}
          strokeWidth={0.8}
          color="#2A2D33"
          className="size-[62%]"
          style={{ fill: hue, fillOpacity: 0.16 }}
        />
      </span>
      <span className="font-price text-foreground flex items-center gap-1.5 px-0.5 text-[15px] font-extrabold">
        {off > 0 && (
          <span className="bg-brand flex h-[18px] items-center rounded-full px-1.5 text-[11px] font-bold text-white">
            <span className="pill-center">
              {formatNumber(off / 100, locale, { style: "percent" })}
            </span>
          </span>
        )}
        {formatNumber(price, locale, {
          style: "currency",
          currency: "USD",
          maximumFractionDigits: 0,
        })}
      </span>
    </div>
  );
}

/** The red desktop half of the auth pages. Decorative but for the logo
 * link and the pitch. */
export function StorePanel() {
  const t = useT("auth.panel");
  return (
    <aside className="bg-brand relative isolate h-dvh overflow-hidden text-white max-lg:hidden">
      <div
        aria-hidden
        className="absolute start-[22%] -end-[30%] -top-[18%] -bottom-[10%] -z-10 grid -rotate-12 grid-cols-3 gap-4 [mask-image:linear-gradient(#000_30%,transparent_72%)] rtl:rotate-12"
      >
        {COLUMNS.map((animation, c) => {
          const tiles = TILES.slice(c * 4, c * 4 + 4);
          return (
            <div key={c} className="overflow-hidden">
              <div
                className={cn(
                  "flex flex-col gap-4 motion-reduce:animate-none",
                  animation,
                )}
              >
                {/* Twice, for a seamless loop. */}
                {[...tiles, ...tiles].map((tile, i) => (
                  <Tile key={i} tile={tile} />
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <Link
        href="/"
        aria-label={t("home")}
        className="absolute start-14 top-12 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        <Logo size={36} tone="ink" />
      </Link>

      <div className="absolute inset-x-14 bottom-14 flex flex-col gap-3.5">
        <h2 className="max-w-[480px] text-[40px] leading-[1.05] font-bold tracking-[-0.03em] rtl:leading-[1.3] rtl:tracking-normal">
          {t("title")}
        </h2>
        <p className="max-w-[440px] text-[15px] leading-[1.55] text-white/88">
          {t("lead")}
        </p>
        <ul className="mt-1.5 flex flex-wrap gap-2">
          {PERKS.map(([icon, key]) => (
            <li
              key={key}
              className="flex h-8 items-center gap-1.5 rounded-full bg-white/16 px-3 text-[13px] font-medium"
            >
              <Icon icon={icon} size={16} />
              {t(key)}
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
