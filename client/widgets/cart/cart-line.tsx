"use client";

import {
  Alert02Icon,
  Delete02Icon,
  SecurityCheckIcon,
  TradeDownIcon,
  TradeUpIcon,
} from "@hugeicons/core-free-icons";
import Image from "next/image";

import { AnimatedNumber } from "~/components/animated-number";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { QtyStepper } from "~/modules/cart/components/qty-stepper";
import { useCartActions } from "~/modules/cart/queries";
import type { CartLine } from "~/modules/cart/types";
import { withChoice } from "~/modules/products/choice";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";

import { LineMenu } from "./line-menu";

const LOW_STOCK = 3;
const PERCENT = { style: "percent" } as const;

/** One line of the cart (PRD §12.5, board `Cart`). */
export function Line({ line }: { line: CartLine }) {
  const t = useT();
  const { setQty, remove, save } = useCartActions();
  const { product, variant, offerId, qty, price, oldPrice, warrantyMonths } =
    line;
  const gone = line.stock === 0;
  const href = withChoice(`/p/${product.id}/${product.slug}`, {
    variant: variant.id,
    offer: offerId,
  });
  return (
    <article className="grid grid-cols-[88px_minmax(0,1fr)_auto] gap-3 p-4 [grid-template-areas:'img_body_menu'_'qty_price_price'] md:grid-cols-[112px_minmax(0,1fr)_auto] md:gap-x-5 md:gap-y-4 md:p-5">
      <Link
        href={href}
        tabIndex={-1}
        aria-hidden
        className={cn(
          "relative size-22 [grid-area:img] md:size-28",
          gone && "opacity-40 grayscale",
        )}
      >
        {product.image && (
          <Image
            src={product.image}
            alt=""
            fill
            sizes="112px"
            draggable={false}
            className="object-contain p-1.5"
          />
        )}
      </Link>
      <div className="flex min-w-0 flex-col items-start gap-1.5 pt-0.5 [grid-area:body]">
        <h3 className="font-sans text-sm leading-5 font-medium tracking-normal md:text-[15px] md:leading-[21px]">
          <Link
            href={href}
            className={cn(
              "hover:text-link focus-visible:ring-ring line-clamp-2 rounded-sm transition-colors duration-200 outline-none focus-visible:ring-2",
              gone && "text-faint",
            )}
          >
            {product.title}
          </Link>
        </h3>
        {variant.label && (
          <span className="text-muted-foreground flex max-w-full items-center gap-1.5 text-[13px]">
            {variant.hex && (
              <span
                aria-hidden
                style={{ backgroundColor: variant.hex }}
                className="ring-foreground/18 size-3 shrink-0 rounded-full ring-1"
              />
            )}
            <span className="truncate">{variant.label}</span>
          </span>
        )}
        <span className="text-muted-foreground flex items-center gap-1.5 text-[13px]">
          <Icon icon={SecurityCheckIcon} size={15} className="text-faint" />
          {warrantyMonths > 0
            ? t("product.warrantyFor", { count: warrantyMonths })
            : t("product.noWarranty")}
        </span>
        <Change line={line} />
      </div>
      <div className="-me-3 -mt-3 [grid-area:menu]">
        <LineMenu
          name={product.title}
          onSave={() => save(line)}
          onRemove={() => remove(line)}
        />
      </div>
      <div className="flex self-end [grid-area:qty]">
        {gone ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => remove(line)}
            className="hover:bg-brand-soft hover:text-link px-2.5"
          >
            <Icon icon={Delete02Icon} size={16} />
            {t("cart.removeShort")}
          </Button>
        ) : (
          <QtyStepper
            line={line}
            onChange={(next) => setQty(offerId, next)}
            onRemove={() => remove(line)}
            className="h-9 w-22 rounded-[10px] md:h-10 md:w-[108px] md:rounded-xl"
          />
        )}
      </div>
      <div className="flex flex-col items-end gap-0.5 self-end [grid-area:price]">
        {!gone && oldPrice !== null && (
          <span className="flex h-5 items-center gap-1.5">
            <span className="bg-brand text-brand-foreground pill-center font-price h-5 rounded-full px-[7px] text-[11px] font-bold">
              <AnimatedNumber
                value={line.discountPct / 100}
                options={PERCENT}
              />
            </span>
            <span className="sr-only">{t("product.was")}</span>
            <s className="text-faint font-price text-[13px] font-medium">
              <AnimatedNumber value={oldPrice * qty} money />
            </s>
          </span>
        )}
        {!gone && oldPrice !== null && (
          <span className="sr-only">{t("product.now")}</span>
        )}
        <strong
          className={cn(
            "font-price text-lg leading-6 font-extrabold ltr:tracking-[-0.01em]",
            gone && "text-faint font-bold line-through",
          )}
        >
          <AnimatedNumber value={price * (gone ? 1 : qty)} money />
        </strong>
        {!gone && qty > 1 && (
          <span className="text-muted-foreground text-xs">
            {t.rich("cart.each", {
              n: () => <AnimatedNumber value={price} money />,
            })}
          </span>
        )}
      </div>
    </article>
  );
}

const CHIP =
  "mt-0.5 flex items-start gap-1.5 text-[13px] leading-[18px] font-medium [&>svg]:mt-0.5";
const BOX = "rounded-lg px-2.5 py-1";

/** What is different since it was added, the most important thing only. */
function Change({ line }: { line: CartLine }) {
  const t = useT("cart");
  const { stock, price, priceWas, lowered } = line;
  if (stock === 0) {
    return (
      <span className={cn(CHIP, BOX, "bg-muted text-ink-hover")}>
        <Icon icon={Alert02Icon} size={14} />
        {t("gone")}
      </span>
    );
  }
  if (priceWas !== null) {
    const down = price < priceWas;
    return (
      <span
        className={cn(
          CHIP,
          BOX,
          down ? "bg-like/10 text-like" : "bg-place text-place-strong",
        )}
      >
        <Icon icon={down ? TradeDownIcon : TradeUpIcon} size={14} />
        <span>
          {t.rich(down ? "dropped" : "wentUp", {
            n: () => <AnimatedNumber value={priceWas} money />,
          })}
        </span>
      </span>
    );
  }
  if (lowered || stock <= LOW_STOCK) {
    return (
      <span className={cn(CHIP, "text-link")}>
        <Icon icon={Alert02Icon} size={14} />
        <span>
          {t.rich("onlyLeft", { n: () => <AnimatedNumber value={stock} /> })}
        </span>
      </span>
    );
  }
  return null;
}
