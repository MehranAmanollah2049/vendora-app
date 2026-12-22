import { ArrowRight01Icon, Location01Icon } from "@hugeicons/core-free-icons";

import type { ReactNode } from "react";

import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { useAddressLine } from "~/modules/addresses/queries";
import type { Address } from "~/modules/addresses/types";
import { useAddressLabel } from "~/modules/addresses/use-address-label";
import { Icon } from "~/ui/icon";

import { Recipient } from "./address-step";

/** The chosen address on the steps after it, and the way back (PRD §12.5). */
export function DeliverCard({ address }: { address: Address }) {
  const t = useT("checkout");
  const lineOf = useAddressLine();
  return (
    <section
      aria-labelledby="deliver-card"
      className="md:border-border flex items-start gap-3 px-4 py-5 md:rounded-2xl md:border md:p-5"
    >
      <span className="bg-muted text-ink-hover grid size-10 shrink-0 place-items-center rounded-xl">
        <Icon icon={Location01Icon} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
        <h2
          id="deliver-card"
          className="font-sans text-[15px] leading-5 font-semibold"
        >
          <DeliverTo label={address.label} />
        </h2>
        <p className="text-muted-foreground text-sm leading-[1.45] wrap-anywhere">
          {lineOf(address)}
        </p>
        <Recipient address={address} />
      </div>
      <StepLink href="/checkout">{t("change")}</StepLink>
    </section>
  );
}

/** "Deliver to Home", the address's name in grey. */
export function DeliverTo({ label }: { label: string }) {
  const { title } = useAddressLabel()(label);
  return useT("checkout").rich("deliverTo", {
    n: () => (
      <bdi className="text-muted-foreground text-sm leading-5">{title}</bdi>
    ),
  });
}

/** "Change ›": from a card to where it is decided. */
export function StepLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="group text-link hover:text-link-hover focus-visible:ring-ring relative flex shrink-0 items-center gap-0.5 rounded-lg text-[13px] leading-5 font-medium transition-colors duration-200 outline-none before:absolute before:-inset-2.5 focus-visible:ring-2 md:text-sm"
    >
      {children}
      <Icon
        icon={ArrowRight01Icon}
        size={14}
        flip
        className="transition-transform duration-300 group-hover:translate-x-[3px] rtl:group-hover:-translate-x-[3px]"
      />
    </Link>
  );
}
