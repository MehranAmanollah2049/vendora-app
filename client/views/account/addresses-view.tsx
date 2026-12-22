"use client";

import {
  Delete02Icon,
  Location01Icon,
  MoreHorizontalIcon,
  PencilEdit02Icon,
  PlusSignIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyState } from "~/components/empty-state";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { StatusBadge } from "~/components/status-badge";
import { Swap } from "~/components/swap";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { AddressForm } from "~/modules/addresses/components/address-form";
import {
  MAX_ADDRESSES,
  useAddresses,
  useAddressLine,
  useDeleteAddress,
  useSaveAddress,
  useSetDefaultAddress,
} from "~/modules/addresses/queries";
import type { Address } from "~/modules/addresses/types";
import { useAddressLabel } from "~/modules/addresses/use-address-label";
import { useErrorText } from "~/modules/auth/use-error-text";
import { Button } from "~/ui/button";
import { Icon, type IconSvgElement } from "~/ui/icon";
import { Popover, PopoverContent, PopoverTrigger } from "~/ui/popover";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import { TOAST_MS } from "~/ui/sonner";
import { Recipient } from "~/widgets/checkout/address-step";
import { PanelPage } from "~/widgets/account-shell/panel-page";

const GRID =
  "flex flex-col gap-3 px-4 pt-3 md:grid md:grid-cols-2 md:gap-4 md:px-0 md:pt-5";
const CARD =
  "border-border bg-background flex min-w-0 flex-col gap-2 rounded-2xl border p-4 md:gap-3 md:px-5 md:py-[18px]";
const MENU_ROW =
  "hover:bg-muted focus-visible:ring-ring relative flex h-10 w-full items-center gap-2.5 overflow-hidden rounded-lg px-2.5 text-start text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset md:h-9 md:text-[13px]";
const EASE = [0.2, 0.8, 0.2, 1] as const;

/**
 * Addresses (PRD §12.6, boards `AccountAddresses`, `MobileAccountAddresses`
 * and their `…Empty`): a card per address with ⋯ (Edit / Set as default /
 * Delete), "Add address" in the title row. At most 10, so never paged.
 */
export function AddressesView() {
  const t = useT("account.addresses");
  const ts = useT("shell");
  const query = useAddresses();
  const addresses = query.data;
  const [form, setForm] = useState<{ open: boolean; address?: Address }>({
    open: false,
  });
  const [deleting, setDeleting] = useState<Address | null>(null);
  const canAdd = !!addresses && addresses.length < MAX_ADDRESSES;
  const add = () => setForm({ open: true });
  const state = query.isError
    ? "error"
    : !addresses
      ? "loading"
      : addresses.length
        ? "ready"
        : "empty";

  return (
    <PanelPage
      title={ts("addresses")}
      action={
        canAdd && (
          <Button variant="icon" aria-label={t("add")} onClick={add}>
            <Icon icon={PlusSignIcon} />
          </Button>
        )
      }
      heading={
        <div className="flex min-h-11 items-center justify-between gap-4 max-md:hidden">
          <div>
            <h1 className="text-[26px] font-bold">{ts("addresses")}</h1>
            <p className="text-muted-foreground mt-1 text-sm">
              {t("subtitle")}
            </p>
          </div>
          {canAdd && (
            <Button onClick={add}>
              <Icon icon={PlusSignIcon} size={18} />
              {t("add")}
            </Button>
          )}
        </div>
      }
    >
      <Swap id={state}>
        {state === "loading" && <AddressesSkeleton />}
        {state === "error" && (
          <EmptyState
            icon={Location01Icon}
            title={t("loadFailed")}
            action={
              <Button variant="secondary" onClick={() => void query.refetch()}>
                {t("retry")}
              </Button>
            }
          />
        )}
        {state === "empty" && (
          <EmptyState
            icon={Location01Icon}
            title={t("empty")}
            description={t("emptyText")}
            action={<Button onClick={add}>{t("addFirst")}</Button>}
          />
        )}
        {state === "ready" && (
          <Cards
            addresses={addresses!}
            onEdit={(address) => setForm({ open: true, address })}
            onDelete={setDeleting}
          />
        )}
      </Swap>
      <AddressForm
        open={form.open}
        address={form.address}
        onOpenChange={(open) => setForm((was) => ({ ...was, open }))}
      />
      <DeleteDialog address={deleting} onClose={() => setDeleting(null)} />
    </PanelPage>
  );
}

function Cards({
  addresses,
  onEdit,
  onDelete,
}: {
  addresses: Address[];
  onEdit: (address: Address) => void;
  onDelete: (address: Address) => void;
}) {
  const t = useT("account.addresses");
  const td = useT("delivery");
  const reduce = useReducedMotion();
  const labelOf = useAddressLabel();
  const lineOf = useAddressLine();
  const setDefault = useSetDefaultAddress();
  const errorText = useErrorText();

  return (
    <div className={GRID}>
      <AnimatePresence initial={false} mode="popLayout">
        {addresses.map((address) => {
          const { title } = labelOf(address.label);
          return (
            <motion.div
              key={address.id}
              layout={!reduce}
              exit={{ scale: 0.85 }}
              transition={{ duration: reduce ? 0 : 0.22, ease: EASE }}
              className={CARD}
            >
              <div className="flex min-h-9 items-center gap-2.5">
                <bdi className="truncate text-[15px] font-semibold">
                  {title}
                </bdi>
                {address.isDefault && (
                  <StatusBadge
                    tone="off"
                    size="sm"
                    className="[&>span]:text-foreground"
                  >
                    {td("default")}
                  </StatusBadge>
                )}
                <CardMenu
                  name={title}
                  onEdit={() => onEdit(address)}
                  onSetDefault={
                    address.isDefault
                      ? undefined
                      : () =>
                          setDefault.mutate(address.id, {
                            onSuccess: () =>
                              toast.success(t("isDefault", { name: title })),
                            onError: (error) =>
                              toast.error(errorText(error), {
                                duration: TOAST_MS.error,
                              }),
                          })
                  }
                  onDelete={() => onDelete(address)}
                />
              </div>
              <p className="text-foreground/80 text-sm leading-[1.5] wrap-anywhere">
                {lineOf(address)}
              </p>
              <Recipient address={address} />
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

function CardMenu({
  name,
  onEdit,
  onSetDefault,
  onDelete,
}: {
  name: string;
  onEdit: () => void;
  /** Left out on the default one. */
  onSetDefault?: () => void;
  onDelete: () => void;
}) {
  const t = useT("account.addresses");
  const [open, setOpen] = useState(false);
  const item = (
    icon: IconSvgElement,
    label: string,
    run: () => void,
    danger = false,
  ) => (
    <button
      type="button"
      onClick={() => {
        setOpen(false);
        run();
      }}
      className={cn(MENU_ROW, danger && "text-link")}
    >
      <Ripple />
      <Icon icon={icon} size={18} />
      {label}
    </button>
  );
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            variant="icon"
            aria-label={t("more", { name })}
            className="-my-1 ms-auto -me-2.5"
          />
        }
      >
        <Icon icon={MoreHorizontalIcon} size={18} />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-48 gap-0.5 p-1.5">
        {item(PencilEdit02Icon, t("edit"), onEdit)}
        {onSetDefault && item(Tick02Icon, t("makeDefault"), onSetDefault)}
        {item(Delete02Icon, t("delete"), onDelete, true)}
      </PopoverContent>
    </Popover>
  );
}

/** Confirms, then offers Undo, which adds the same address again. */
function DeleteDialog({
  address,
  onClose,
}: {
  address: Address | null;
  onClose: () => void;
}) {
  const t = useT("account.addresses");
  const labelOf = useAddressLabel();
  const lineOf = useAddressLine();
  const errorText = useErrorText();
  const remove = useDeleteAddress();
  const save = useSaveAddress();
  // The words stay while it closes.
  const [shown, setShown] = useState(address);
  if (address && address !== shown) setShown(address);
  const onError = (error: Error) =>
    toast.error(errorText(error), { duration: TOAST_MS.error });
  const confirm = () => {
    if (!shown || remove.isPending) return;
    remove.mutate(shown, {
      onSuccess: () => {
        onClose();
        const { id: _, line2, postalCode, ...rest } = shown;
        toast.success(t("deleted"), {
          duration: TOAST_MS.undo,
          className: "toast-undo",
          action: {
            label: t("undo"),
            onClick: () =>
              save.mutate(
                {
                  ...rest,
                  line2: line2 ?? undefined,
                  postalCode: postalCode ?? undefined,
                },
                { onError },
              ),
          },
        });
      },
      onError,
    });
  };

  return (
    <ResponsiveDialog
      open={address !== null}
      onOpenChange={(open) => !open && onClose()}
    >
      <ResponsiveDialogContent>
        {shown && (
          <>
            <ResponsiveDialogHeader
              title={t("deleteTitle", { name: labelOf(shown.label).title })}
            />
            <ResponsiveDialogBody>
              <p className="text-muted-foreground text-sm leading-[1.55]">
                {t("deleteText", { line: lineOf(shown) })}
              </p>
            </ResponsiveDialogBody>
            <ResponsiveDialogFooter confirm>
              <Button
                variant="destructive"
                loading={remove.isPending}
                onClick={confirm}
              >
                {t("delete")}
              </Button>
              <Button variant="secondary" onClick={onClose}>
                {t("keep")}
              </Button>
            </ResponsiveDialogFooter>
          </>
        )}
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

function AddressesSkeleton() {
  return (
    <div aria-hidden className={GRID}>
      {[0, 1].map((i) => (
        <div key={i} className={CARD}>
          <div className="flex min-h-9 items-center">
            <Skeleton className="h-4 w-20" />
          </div>
          <Skeleton className="h-3.5 w-4/5" />
          <Skeleton className="h-3.5 w-1/2" />
        </div>
      ))}
    </div>
  );
}
