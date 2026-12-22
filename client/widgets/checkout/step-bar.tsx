import {
  CreditCardIcon,
  DeliveryTruck01Icon,
  Location01Icon,
  ShoppingCart01Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { Fragment } from "react";

import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { Icon } from "~/ui/icon";

const STEPS = [
  { key: "cart", icon: ShoppingCart01Icon, href: "/cart" },
  { key: "address", icon: Location01Icon, href: "/checkout" },
  {
    key: "shipping",
    icon: DeliveryTruck01Icon,
    href: "/checkout?step=shipping",
  },
  { key: "payment", icon: CreditCardIcon, href: "/checkout?step=payment" },
] as const;
export type Step = (typeof STEPS)[number]["key"];

/** Cart → Address → Shipping → Payment (PRD §12.5). The steps that are done
 * lead back to themselves; `done`: all of them, once paid. */
export function StepBar({
  current,
  className,
}: {
  current: Step | "done";
  className?: string;
}) {
  const t = useT("cart.steps");
  const at =
    current === "done"
      ? STEPS.length
      : STEPS.findIndex(({ key }) => key === current);
  return (
    <ol
      aria-label={t("label")}
      className={cn(
        "max-md:border-muted mx-auto flex w-full items-center gap-1.5 px-4 pt-3.5 pb-3 max-md:border-b-8 md:mb-7 md:max-w-[760px] md:gap-2.5 md:p-0",
        className,
      )}
    >
      {STEPS.map(({ key, icon, href }, i) => {
        const done = i < at;
        const step = (
          <>
            <span
              className={cn(
                "grid size-7 shrink-0 place-items-center rounded-full transition-[background-color,color,box-shadow] duration-300 md:size-8",
                i === at
                  ? "bg-brand text-brand-foreground ring-brand-soft ring-4"
                  : done
                    ? "bg-brand-soft text-brand"
                    : "bg-muted",
              )}
            >
              <Icon icon={done ? Tick02Icon : icon} size={16} />
            </span>
            {t(key)}
          </>
        );
        return (
          <Fragment key={key}>
            {i > 0 && (
              <li
                aria-hidden
                className={cn(
                  "h-0.5 min-w-1 flex-1 rounded-full transition-colors duration-300 max-md:mb-4 md:min-w-4",
                  i <= at ? "bg-brand" : "bg-badge-border",
                )}
              />
            )}
            <li
              aria-current={i === at ? "step" : undefined}
              className={cn(
                "text-sm whitespace-nowrap max-md:text-[11px]",
                i === at
                  ? "font-semibold"
                  : done
                    ? "text-ink-hover font-medium"
                    : "text-faint font-medium",
              )}
            >
              {done ? (
                <Link
                  href={href}
                  className={cn(
                    STEP,
                    "hover:text-link focus-visible:ring-ring rounded-lg transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-offset-4",
                  )}
                >
                  {step}
                </Link>
              ) : (
                <span className={STEP}>{step}</span>
              )}
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}

const STEP =
  "flex items-center gap-2 max-md:w-[58px] max-md:flex-col max-md:gap-[5px]";
