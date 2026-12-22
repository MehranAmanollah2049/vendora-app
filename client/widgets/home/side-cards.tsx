"use client";

import {
  DeliveryTruck01Icon,
  PlusSignIcon,
  Wallet01Icon,
} from "@hugeicons/core-free-icons";
import type { ReactNode } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { SeeAll } from "~/components/slider";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { ByViewer } from "~/modules/auth/components/by-viewer";
import { useCart } from "~/modules/cart/queries";
import { useWallet } from "~/modules/wallet/queries";
import { Icon, type IconSvgElement } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";

const CARD =
  "flex h-full flex-col justify-between gap-3 rounded-2xl p-4 md:gap-3.5 md:px-[22px] md:py-5";
const STEP = 500;
const WHOLE_DOLLARS = { maximumFractionDigits: 0 };

/** The icon tile, the title and, on desktop, one line. */
function Heading({
  icon,
  tile,
  title,
  text,
}: {
  icon: IconSvgElement;
  tile: string;
  title: ReactNode;
  text: string;
}) {
  return (
    <div className="flex items-center gap-2 md:gap-2.5">
      <span
        className={cn(
          "grid size-8 shrink-0 place-items-center rounded-lg md:size-10 md:rounded-xl",
          tile,
        )}
      >
        <Icon icon={icon} size={18} className="md:size-5" />
      </span>
      <div className="flex min-w-0 flex-col">
        <h2 className="text-sm leading-[1.15] font-bold md:text-base md:leading-normal ltr:tracking-[-0.02em]">
          {title}
        </h2>
        <p className="text-[13px] opacity-80 max-md:hidden">{text}</p>
      </div>
    </div>
  );
}

const PILL =
  "bg-background text-link hover:bg-brand-soft focus-visible:ring-background focus-visible:ring-offset-brand relative flex h-[30px] shrink-0 items-center gap-1 self-start rounded-lg px-2.5 text-xs font-semibold transition-colors duration-200 outline-none before:absolute before:-inset-2 focus-visible:ring-2 focus-visible:ring-offset-2 md:h-[38px] md:gap-1.5 md:self-end md:px-3.5 md:text-[13px]";

const BOTTOM =
  "flex flex-col justify-between gap-2.5 md:flex-row md:items-end md:gap-3";

/** The red wallet card (PRD §4.21). */
export function WalletCard() {
  const t = useT();
  return (
    <div className={cn(CARD, "bg-brand text-brand-foreground")}>
      <Heading
        icon={Wallet01Icon}
        tile="bg-white/16"
        title={
          <>
            <span className="max-md:hidden">{t("home.wallet")}</span>
            <span className="md:hidden">{t("home.walletShort")}</span>
          </>
        }
        text={t("home.walletText")}
      />
      <ByViewer
        guest={
          <div className={BOTTOM}>
            <p className="text-xs leading-[1.4] md:text-sm">
              {t("home.walletGuest")}
            </p>
            <Link href="/login" className={PILL}>
              <Ripple />
              {t("shell.signIn")}
            </Link>
          </div>
        }
        member={() => (
          <div className={BOTTOM}>
            <p className="flex flex-col md:gap-0.5">
              <span className="text-xs opacity-80">{t("home.balance")}</span>
              <strong className="font-price text-xl leading-[1.25] font-extrabold md:text-[28px] ltr:tracking-[-0.02em]">
                <Balance />
              </strong>
            </p>
            <Link href="/account/wallet" className={PILL}>
              <Ripple />
              <Icon icon={PlusSignIcon} size={16} className="max-md:hidden" />
              {t("home.topUp")}
            </Link>
          </div>
        )}
      />
    </div>
  );
}

/** Counts up from $0.00 when it is known; never a wrong $0.00. */
function Balance() {
  const { data, isError } = useWallet();
  if (isError && !data) return "—";
  return <AnimatedNumber value={data?.balance ?? 0} money />;
}

/** The white shipping card. `over` is in cents, `null` when never free. */
export function ShippingCard({ over }: { over: number | null }) {
  const t = useT("home");
  const { cart } = useCart();
  const count = cart?.totals.itemCount ?? 0;
  const live = cart?.shipments.filter((s) => s.subtotal > 0) ?? [];
  const next =
    over === null
      ? undefined
      : live
          .filter((s) => s.shippingFee > 0)
          .sort((a, b) => b.subtotal - a.subtotal)[0];
  const subtotal = (cart?.totals.items ?? 0) - (cart?.totals.discount ?? 0);
  const left = next ? Math.max(0, over! - next.subtotal) : 0;
  // "Add items under $15" when $12 is missing.
  const under = Math.ceil(left / STEP) * STEP;
  const percent = next
    ? Math.floor((next.subtotal / over!) * 100)
    : count > 0
      ? 100
      : 0;
  return (
    <div className={cn(CARD, "border-border border")}>
      <Heading
        icon={DeliveryTruck01Icon}
        tile="bg-muted"
        title={
          over === null
            ? t("shipping")
            : t.rich("freeShipping", {
                n: () => (
                  <AnimatedNumber
                    value={over}
                    money
                    options={over % 100 === 0 ? WHOLE_DOLLARS : undefined}
                  />
                ),
              })
        }
        text={t("shippingText")}
      />
      {/* The free shipping counts per store (PRD §4.11): the one that is
          nearest to it is what is left to do. */}
      <div className="flex flex-col gap-2">
        <p className="text-muted-foreground flex min-h-4 justify-between gap-2 text-xs md:min-h-5 md:text-[13px]">
          {count === 0 ? (
            t("cartEmpty")
          ) : over !== null && !next ? (
            <span className="text-like font-medium">{t("unlocked")}</span>
          ) : (
            <>
              <span className="truncate">
                <span className="max-md:sr-only">
                  {next && live.length > 1 ? next.store.name : t("cart")}{" "}
                </span>
                <strong className="text-foreground font-semibold">
                  <AnimatedNumber value={next?.subtotal ?? subtotal} money />
                </strong>
              </span>
              {next && (
                <span className="text-foreground shrink-0 font-medium">
                  {t.rich("toGo", {
                    n: () => <AnimatedNumber value={left} money />,
                  })}
                </span>
              )}
            </>
          )}
        </p>
        {over !== null && (
          <span
            role="progressbar"
            aria-label={t("progress")}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="bg-muted h-1.5 w-full overflow-hidden rounded-full"
          >
            <span
              style={{ width: `${percent}%` }}
              className="bg-brand block h-full rounded-full transition-[width] duration-700 ease-[cubic-bezier(.22,1,.36,1)] motion-reduce:transition-none"
            />
          </span>
        )}
        <SeeAll
          href={
            next
              ? `/products?seller=${next.store.slug}&price_max=${under}`
              : "/products"
          }
          className="text-link hover:text-link-hover self-start font-medium max-md:text-xs"
        >
          {next ? (
            <>
              <span className="max-md:hidden">
                {t.rich("addUnder", {
                  n: () => (
                    <AnimatedNumber
                      value={under}
                      money
                      options={WHOLE_DOLLARS}
                    />
                  ),
                })}
              </span>
              <span className="md:hidden">{t("addItems")}</span>
            </>
          ) : (
            t(count === 0 ? "startShopping" : "keepShopping")
          )}
        </SeeAll>
      </div>
    </div>
  );
}
