"use client";

import {
  Add01Icon,
  AlertCircleIcon,
  Location01Icon,
  PencilEdit02Icon,
} from "@hugeicons/core-free-icons";
import { AnimatePresence } from "motion/react";
import { useLocale } from "next-intl";
import { useId, useState, type ReactNode } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { Collapse } from "~/components/collapse";
import { EmptyState } from "~/components/empty-state";
import { MovingRow } from "~/components/moving";
import { StatusBadge } from "~/components/status-badge";
import { Swap } from "~/components/swap";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatNumber, localizeDigits } from "~/lib/numbers";
import { choosePlace } from "~/modules/addresses/chosen-place";
import { AddressForm } from "~/modules/addresses/components/address-form";
import {
  MAX_ADDRESSES,
  useAddresses,
  useAddressLine,
} from "~/modules/addresses/queries";
import type { Address } from "~/modules/addresses/types";
import { useAddressLabel } from "~/modules/addresses/use-address-label";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";

/** PRD §3.20. */

/** "Where should we deliver?" (PRD §12.5, boards `Checkout`,
 * `CheckoutNewAddress` and their `Mobile…`). */
export function AddressStep({ chosen }: { chosen: Address | undefined }) {
  const t = useT();
  const locale = useLocale() as Locale;
  const { data, isError, isFetching, refetch } = useAddresses();
  // Untouched, it opens by itself for whoever has no address yet.
  const [form, setForm] = useState<{ open: boolean; address?: Address }>();
  const add = () => setForm({ open: true });

  let state: "loading" | "error" | "empty" | "list";
  let content: ReactNode;
  if (data) {
    state = data.length > 0 ? "list" : "empty";
    content =
      data.length > 0 ? (
        <List
          addresses={data}
          chosen={chosen}
          onAdd={add}
          onEdit={(address) => setForm({ open: true, address })}
        />
      ) : (
        <EmptyState
          size="sm"
          icon={Location01Icon}
          title={t("delivery.emptyTitle")}
          description={t("checkout.emptyText")}
          action={
            <Button onClick={add} icon={<Icon icon={Add01Icon} size={18} />}>
              {t("checkout.addFirst")}
            </Button>
          }
        />
      );
  } else if (isError) {
    state = "error";
    content = (
      <EmptyState
        size="sm"
        icon={AlertCircleIcon}
        title={t("delivery.loadFailed")}
        action={
          <Button
            variant="secondary"
            size="sm"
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

  return (
    <section
      aria-labelledby="deliver-to"
      className="md:border-border px-4 py-5 md:rounded-2xl md:border md:p-5"
    >
      <div className="mb-4 flex min-h-[22px] items-center justify-between gap-3">
        <h2
          id="deliver-to"
          className="text-lg leading-tight font-bold ltr:tracking-[-0.02em]"
        >
          {t("checkout.where")}
        </h2>
        {!!data?.length && (
          <span className="bg-muted text-muted-foreground pill-center h-[22px] shrink-0 rounded-full px-[9px] text-xs font-semibold">
            <span>
              {t.rich("checkout.savedCount", {
                max: formatNumber(MAX_ADDRESSES, locale),
                n: () => <AnimatedNumber value={data.length} />,
              })}
            </span>
          </span>
        )}
      </div>
      <Swap id={state}>{content}</Swap>
      <AddressForm
        open={form?.open ?? data?.length === 0}
        address={form?.address}
        onOpenChange={(open) => setForm((was) => ({ ...was, open }))}
        onSaved={({ id }) => choosePlace("deliver_address", id)}
      />
    </section>
  );
}

function List({
  addresses,
  chosen,
  onAdd,
  onEdit,
}: {
  addresses: Address[];
  chosen: Address | undefined;
  onAdd: () => void;
  onEdit: (address: Address) => void;
}) {
  const t = useT();
  const group = useId();
  const lineOf = useAddressLine();
  const labelOf = useAddressLabel();
  return (
    <div className="flex flex-col gap-3">
      <div
        role="radiogroup"
        aria-labelledby="deliver-to"
        // Gaps are the rows' padding, so a new or removed address glides.
        className="-mb-3 flex flex-col"
      >
        <AnimatePresence initial={false}>
          {addresses.map((address) => {
            const { title } = labelOf(address.label);
            return (
              <MovingRow key={address.id}>
                <div className="relative mb-3">
                  <label className="group/place border-badge-border hover:border-faint/50 has-checked:border-brand has-focus-visible:ring-ring flex cursor-pointer items-start gap-3.5 rounded-[14px] border p-4 transition-[border-color,box-shadow] duration-200 has-checked:shadow-[0_0_0_1px_var(--color-brand)] has-focus-visible:ring-2 has-focus-visible:ring-offset-2">
                    <input
                      type="radio"
                      name={group}
                      checked={address.id === chosen?.id}
                      onChange={() =>
                        choosePlace("deliver_address", address.id)
                      }
                      className="sr-only"
                    />
                    <span
                      aria-hidden
                      className="border-faint/50 group-has-checked/place:border-brand mt-px size-5 shrink-0 rounded-full border-2 transition-[border-color,border-width] duration-200 group-has-checked/place:border-[6px]"
                    />
                    {/* The end padding is Edit's column. */}
                    <span className="flex min-w-0 flex-1 flex-col gap-1 pe-18">
                      <span className="flex min-h-[22px] items-center gap-2 text-sm font-semibold">
                        <bdi className="text-muted-foreground truncate">
                          {title}
                        </bdi>
                        {address.isDefault && (
                          <StatusBadge
                            tone="off"
                            size="sm"
                            className="[&>span]:text-foreground"
                          >
                            {t("delivery.default")}
                          </StatusBadge>
                        )}
                      </span>
                      <span className="text-muted-foreground text-sm leading-[1.45] wrap-anywhere">
                        {lineOf(address)}
                      </span>
                      <Recipient address={address} />
                    </span>
                  </label>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={t("checkout.editName", { name: title })}
                    onClick={() => onEdit(address)}
                    icon={<Icon icon={PencilEdit02Icon} size={16} />}
                    className="text-muted-foreground hover:text-foreground absolute end-2 top-2.5 gap-1.5 px-2.5"
                  >
                    {t("checkout.edit")}
                  </Button>
                </div>
              </MovingRow>
            );
          })}
        </AnimatePresence>
      </div>
      {/* Leaves at the limit, by closing (PRD §14.1). */}
      <Collapse show={addresses.length < MAX_ADDRESSES}>
        <button
          type="button"
          onClick={onAdd}
          className="border-faint/50 text-link hover:border-brand/40 hover:bg-brand-soft/50 focus-visible:ring-ring relative flex h-14 items-center justify-center gap-2 rounded-[14px] border-[1.5px] border-dashed text-sm font-medium transition-[background-color,border-color] duration-200 outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
        >
          <Ripple />
          <Icon icon={Add01Icon} size={18} />
          {t("delivery.add")}
        </button>
      </Collapse>
    </div>
  );
}

/** "Alex Morgan · +964…". */
export function Recipient({
  address: { recipientName, phone },
}: {
  address: Pick<Address, "recipientName" | "phone">;
}) {
  const locale = useLocale() as Locale;
  return (
    <span className="text-muted-foreground text-sm leading-[1.45]">
      <bdi>{recipientName}</bdi> ·{" "}
      <bdi dir="ltr">{localizeDigits(phone, locale)}</bdi>
    </span>
  );
}

const Loading = () => (
  <div className="flex flex-col gap-3">
    {[0, 1].map((i) => (
      <div
        key={i}
        className="border-badge-border flex gap-3.5 rounded-[14px] border p-4"
      >
        <Skeleton className="size-5 shrink-0 rounded-full" />
        <div className="flex h-[72px] flex-1 flex-col gap-2.5 pt-0.5">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-3.5 w-4/5" />
          <Skeleton className="h-3.5 w-1/2" />
        </div>
      </div>
    ))}
    <Skeleton className="h-14 rounded-[14px]" />
  </div>
);
