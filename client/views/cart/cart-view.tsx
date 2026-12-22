"use client";

import {
  Alert02Icon,
  AlertCircleIcon,
  ShoppingCart01Icon,
} from "@hugeicons/core-free-icons";
import { AnimatePresence } from "motion/react";
import { useRef, type ReactNode } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { Collapse } from "~/components/collapse";
import { EmptyState } from "~/components/empty-state";
import { SeeAll } from "~/components/slider";
import { Swap } from "~/components/swap";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { badgeCount, linesOf, useCart } from "~/modules/cart/queries";
import type { Cart } from "~/modules/cart/types";
import { ProductStrip } from "~/modules/products/components/product-strip";
import { useVisits } from "~/modules/visits/queries";
import { Button, buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import { Folding } from "~/widgets/cart/folding";
import { Saved } from "~/widgets/cart/saved";
import { Shipment } from "~/widgets/cart/shipment";
import { CartBar, Summary } from "~/widgets/cart/summary";
import { PageActions } from "~/widgets/phone-bars/page-actions";
import { StepBar } from "~/widgets/checkout/step-bar";

const GRID =
  "grid items-start md:gap-6 lg:grid-cols-[minmax(0,1fr)_340px] [&>*]:min-w-0";

/** `/cart` (PRD §12.5, boards `Cart`, `MobileCart` and their `…Empty`). */
export function CartView() {
  const t = useT();
  const { cart, isError, isFetching, refetch } = useCart();
  const count = badgeCount(cart);

  let state: "loading" | "error" | "items" | "empty";
  let content: ReactNode;
  if (cart) {
    state = count > 0 ? "items" : "empty";
    content = count > 0 ? <Full cart={cart} /> : <Empty cart={cart} />;
  } else if (isError) {
    state = "error";
    content = (
      <EmptyState
        icon={AlertCircleIcon}
        title={t("cart.loadFailed")}
        action={
          <Button
            variant="secondary"
            loading={isFetching}
            onClick={() => void refetch()}
          >
            {t("auth.code.retry")}
          </Button>
        }
      />
    );
  } else {
    state = "loading";
    content = <Loading />;
  }

  const pill = count > 0 && <ItemCount count={count} />;
  return (
    <div className="flex flex-1 flex-col">
      <div className="bg-background border-border sticky top-0 z-30 border-b px-4 pt-[env(safe-area-inset-top)] md:hidden">
        <div className="flex h-14 items-center gap-2">
          <h1 className="text-xl font-bold">{t("shell.cart")}</h1>
          {pill}
          <div className="ms-auto -me-2 flex">
            <PageActions cart={false} />
          </div>
        </div>
      </div>
      <div className="mx-auto w-full max-w-[1320px] md:px-6 md:pt-6 md:pb-16">
        <Swap id={state} className="flex flex-col">
          {content}
        </Swap>
      </div>
    </div>
  );
}

function ItemCount({ count }: { count: number }) {
  const t = useT("cart");
  return (
    <span className="bg-muted text-muted-foreground pill-center h-[22px] rounded-full px-[9px] text-xs font-semibold">
      <span>
        {t.rich("items", {
          count,
          n: () => <AnimatedNumber value={count} />,
        })}
      </span>
    </span>
  );
}

const Title = ({ count }: { count: number }) => {
  const t = useT("cart");
  return (
    <div className="mb-5 flex items-center gap-2.5 max-md:hidden">
      <h1 className="text-[26px] leading-tight font-bold">{t("title")}</h1>
      <ItemCount count={count} />
    </div>
  );
};

function Full({ cart }: { cart: Cart }) {
  const t = useT("cart");
  const list = useRef<HTMLDivElement>(null);
  const changed = linesOf(cart).some(
    (l) => l.stock === 0 || l.priceWas !== null || l.lowered,
  );
  const live = cart.shipments.filter((s) => s.lines.some((l) => l.stock > 0));
  return (
    <>
      <StepBar current="cart" />
      <Title count={badgeCount(cart)} />
      <div className={GRID}>
        <div
          ref={list}
          tabIndex={-1}
          aria-label={t("title")}
          role="group"
          className="flex flex-col outline-none"
        >
          <div role="status">
            <Collapse show={changed}>
              <p className="bg-place text-place-strong flex items-start gap-2.5 rounded-xl px-3.5 py-3 text-[13px] leading-[1.45] max-md:mx-4 max-md:mt-3 max-md:mb-1 md:mb-4 md:text-sm">
                <Icon
                  icon={Alert02Icon}
                  size={18}
                  className="text-fair-text mt-px"
                />
                {t("changed")}
              </p>
            </Collapse>
          </div>
          {/* The button that took a line away went with it: the keyboard goes
              on from the list. */}
          <AnimatePresence
            initial={false}
            onExitComplete={() => {
              if (document.activeElement === document.body) {
                list.current?.focus({ preventScroll: true });
              }
            }}
          >
            {cart.shipments.map((shipment, i) => (
              <Folding key={shipment.store.slug} className="md:pb-4">
                <Shipment
                  shipment={shipment}
                  first={i === 0}
                  number={live.indexOf(shipment) + 1 || undefined}
                />
              </Folding>
            ))}
          </AnimatePresence>
          <Collapse show={cart.saved.length > 0}>
            <div className="md:pt-4">
              <Saved lines={cart.saved} />
            </div>
          </Collapse>
        </div>
        <Summary cart={cart} />
      </div>
      {/* What the bar covers. */}
      <div className="h-24 md:hidden" />
      <CartBar cart={cart} />
    </>
  );
}

function Empty({ cart }: { cart: Cart }) {
  const t = useT();
  const visits = (useVisits().data ?? []).slice(0, 5);
  return (
    <>
      <div className="flex flex-col items-center gap-3 px-6 py-14 text-center md:py-18">
        <span className="bg-muted text-muted-foreground mb-2 grid size-24 place-items-center rounded-full">
          <Icon icon={ShoppingCart01Icon} size={40} />
        </span>
        <h2 className="text-[22px] leading-tight font-bold md:text-[26px]">
          {t("cart.empty")}
        </h2>
        <p className="text-muted-foreground mb-2 max-w-[340px] text-sm leading-normal">
          {t("cart.emptyText")}
        </p>
        <Link
          href="/deals"
          className={buttonVariants({ size: "lg", className: "px-7" })}
        >
          <Ripple />
          {t("cart.browseDeals")}
        </Link>
      </div>
      <Collapse show={cart.saved.length > 0}>
        <div className="md:pb-8">
          <Saved lines={cart.saved} />
        </div>
      </Collapse>
      <Collapse show={visits.length > 0}>
        <section
          aria-label={t("home.recent")}
          className="flex flex-col gap-3 max-md:px-4 max-md:pb-6 md:gap-3.5"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold">{t("home.recent")}</h2>
            <SeeAll href="/account/visits" title={t("home.recent")} />
          </div>
          <ProductStrip products={visits} />
        </section>
      </Collapse>
    </>
  );
}

const Loading = () => (
  <>
    <StepBar current="cart" />
    <Skeleton className="mb-5 h-8 w-44 max-md:hidden" />
    <div className={GRID}>
      <div className="md:border-border md:rounded-2xl md:border">
        {[0, 1].map((i) => (
          <div key={i} className="flex gap-3 p-4 md:gap-5 md:p-5">
            <div className="flex flex-col gap-3 md:gap-4">
              <Skeleton className="size-22 rounded-xl md:size-28" />
              <Skeleton className="h-9 w-22 rounded-[10px] md:h-10 md:w-[108px] md:rounded-xl" />
            </div>
            <div className="flex flex-1 flex-col gap-2.5 pt-1">
              <Skeleton className="h-4 w-4/5" />
              <Skeleton className="h-3.5 w-2/5" />
              <Skeleton className="h-3.5 w-1/3" />
            </div>
          </div>
        ))}
      </div>
      <Skeleton className="h-[330px] rounded-2xl max-lg:hidden" />
    </div>
  </>
);
