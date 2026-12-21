"use client";

import { ShoppingCart01Icon } from "@hugeicons/core-free-icons";
import Image from "next/image";
import { AnimatePresence } from "motion/react";

import { AnimatedNumber } from "~/components/animated-number";
import { CountPill } from "~/components/filter-controls";
import { Moving } from "~/components/moving";
import { SeeAll } from "~/components/slider";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { nameOf, useCartActions } from "~/modules/cart/queries";
import type { SavedLine } from "~/modules/cart/types";
import { withChoice } from "~/modules/products/choice";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";

/** What waits in Favorites for another day (PRD §12.5): small cards, rows on
 * phones. */
export function Saved({ lines }: { lines: SavedLine[] }) {
  const t = useT("cart");
  return (
    <section
      aria-label={t("saved")}
      className="max-md:border-muted flex flex-col gap-3 max-md:border-t-8 max-md:px-4 max-md:py-5 md:gap-3.5"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          {t("saved")}
          <CountPill count={lines.length} />
        </h2>
        <SeeAll
          href="/account/lists"
          className="text-link hover:text-link-hover font-medium"
        >
          {t("allFavorites")}
        </SeeAll>
      </div>
      <ul className="md:grid md:grid-cols-4 md:gap-3">
        <AnimatePresence initial={false} mode="popLayout">
          {lines.map((line) => (
            <Moving key={line.offerId}>
              <Card line={line} />
            </Moving>
          ))}
        </AnimatePresence>
      </ul>
    </section>
  );
}

function Card({ line }: { line: SavedLine }) {
  const t = useT();
  const { move, pendingId } = useCartActions();
  const { product, variant, offerId, price, stock } = line;
  const href = withChoice(`/p/${product.id}/${product.slug}`, {
    variant: variant.id,
    offer: offerId,
  });
  return (
    <div className="border-border flex h-full min-w-0 gap-3 py-3 max-md:items-center max-md:border-b md:flex-col md:gap-2.5 md:rounded-[14px] md:border md:p-3.5">
      <Link
        href={href}
        tabIndex={-1}
        aria-hidden
        className="relative aspect-square shrink-0 max-md:w-16"
      >
        {product.image && (
          <Image
            src={product.image}
            alt=""
            fill
            sizes="(max-width: 767px) 64px, 200px"
            draggable={false}
            className="object-contain p-1.5 md:p-3"
          />
        )}
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <Link
          href={href}
          className="hover:text-link focus-visible:ring-ring line-clamp-1 rounded-sm text-sm leading-[19px] font-medium transition-colors duration-200 outline-none focus-visible:ring-2 md:line-clamp-2 md:h-[38px]"
        >
          {nameOf(line)}
        </Link>
        <strong className="font-price text-[15px] font-extrabold">
          <AnimatedNumber value={price} money />
        </strong>
      </div>
      <Button
        variant="secondary"
        size="sm"
        disabled={stock === 0}
        icon={<Icon icon={ShoppingCart01Icon} size={16} />}
        loading={pendingId === offerId}
        onClick={() => pendingId !== offerId && move(line)}
      >
        {t(stock === 0 ? "product.outOfStock" : "cart.move")}
      </Button>
    </div>
  );
}
