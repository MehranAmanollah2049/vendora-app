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
import { Icon, type IconSvgElement } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";

const CARD =
  "flex h-full flex-col justify-between gap-3 rounded-2xl p-4 md:gap-3.5 md:px-[22px] md:py-5";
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
                {/* shortcut: always 0, true until the ledger exists (7D). */}
                <AnimatedNumber value={0} money />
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

/** The white shipping card. `over` is in cents, `null` when never free. */
export function ShippingCard({ over }: { over: number | null }) {
  const t = useT("home");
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
      {/* shortcut: every cart is empty until there is one (7A), which adds the
          total, the progress and what is left to go. */}
      <div className="flex flex-col items-start gap-2">
        <p className="text-muted-foreground text-xs md:text-[13px]">
          {t("cartEmpty")}
        </p>
        {over !== null && (
          <span aria-hidden className="bg-muted h-1.5 w-full rounded-full" />
        )}
        <SeeAll
          href="/products"
          className="text-link hover:text-link-hover font-medium max-md:text-xs"
        >
          {t("startShopping")}
        </SeeAll>
      </div>
    </div>
  );
}
