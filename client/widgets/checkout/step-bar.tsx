import {
  CreditCardIcon,
  DeliveryTruck01Icon,
  Location01Icon,
  ShoppingCart01Icon,
} from "@hugeicons/core-free-icons";
import { Fragment } from "react";

import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { Icon } from "~/ui/icon";

const STEPS = [
  { key: "cart", icon: ShoppingCart01Icon },
  { key: "address", icon: Location01Icon },
  { key: "shipping", icon: DeliveryTruck01Icon },
  { key: "payment", icon: CreditCardIcon },
] as const;

/** Cart → Address → Shipping → Payment (PRD §12.5).
 * shortcut: always at the cart; checkout (7B) adds the steps that are done. */
export function StepBar() {
  const t = useT("cart.steps");
  return (
    <ol
      aria-label={t("label")}
      className="border-border mx-auto flex w-full items-center gap-1.5 px-4 pt-3.5 pb-3 max-md:border-b md:mb-7 md:max-w-[760px] md:gap-2.5 md:p-0"
    >
      {STEPS.map(({ key, icon }, i) => (
        <Fragment key={key}>
          {i > 0 && (
            <li
              aria-hidden
              className="bg-badge-border h-0.5 min-w-4 flex-1 rounded-full max-md:mb-4"
            />
          )}
          <li
            aria-current={i === 0 ? "step" : undefined}
            className={cn(
              "flex items-center gap-2 text-sm whitespace-nowrap max-md:w-[58px] max-md:flex-col max-md:gap-[5px] max-md:text-[11px]",
              i === 0 ? "font-semibold" : "text-faint font-medium",
            )}
          >
            <span
              className={cn(
                "grid size-7 shrink-0 place-items-center rounded-full md:size-8",
                i === 0
                  ? "bg-brand text-brand-foreground ring-brand-soft ring-4"
                  : "bg-muted",
              )}
            >
              <Icon icon={icon} size={16} />
            </span>
            {t(key)}
          </li>
        </Fragment>
      ))}
    </ol>
  );
}
