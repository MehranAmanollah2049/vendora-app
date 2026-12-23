"use client";

import { useLocale } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { ResponsiveSelect } from "~/components/responsive-select";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatDayMonth } from "~/lib/dates";
import { formatNumber } from "~/lib/numbers";
import { useErrorText } from "~/modules/auth/use-error-text";
import { useUpdateOffer } from "~/modules/seller/queries";
import type { SellerOffer } from "~/modules/seller/types";
import { Button } from "~/ui/button";
import { Input } from "~/ui/input";
import { TOAST_MS } from "~/ui/sonner";

import { DAY, formOf, KEEP, patchOf, SALE_DAYS, type Form } from "./offer-form";
import {
  Field,
  MoneyInput,
  problems,
  SHIPS_IN,
  WARRANTY,
} from "./sell-product-view";

/** A list of choices that always holds the offer's own value. */
const withValue = (values: number[], value: number) =>
  [...new Set([...values, value])].sort((a, b) => a - b);

/** Edit offer (board `SellerOffers` → ⋯ → Edit): price, sale, stock,
 * warranty, ships-in and the note, saved together. */
export function OfferDialog({
  offer,
  onClose,
}: {
  offer: SellerOffer | null;
  onClose: () => void;
}) {
  const t = useT("seller.offers");
  // The form stays while it closes.
  const [shown, setShown] = useState(offer);
  if (offer && offer !== shown) setShown(offer);
  return (
    <ResponsiveDialog
      open={offer !== null}
      onOpenChange={(o) => !o && onClose()}
    >
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader
          title={t("editTitle")}
          description={
            shown &&
            (shown.variant.label
              ? `${shown.product.title} · ${shown.variant.label}`
              : shown.product.title)
          }
        />
        {shown && (
          // A new offer opens with its own values.
          <EditForm key={shown.id} offer={shown} onSaved={onClose} />
        )}
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

function EditForm({
  offer,
  onSaved,
}: {
  offer: SellerOffer;
  onSaved: () => void;
}) {
  const t = useT("seller.offers");
  const ts = useT("seller.sell");
  const locale = useLocale() as Locale;
  const errorText = useErrorText();
  const update = useUpdateOffer();
  const [form, setForm] = useState(() => formOf(offer));
  const [tried, setTried] = useState(false);
  // The sale ends this many days from when the form opened.
  const [now] = useState(Date.now);
  const bad: Partial<ReturnType<typeof problems>> = tried ? problems(form) : {};
  const set = (key: keyof Form) => (value: string) =>
    setForm((f) => ({ ...f, [key]: value }));
  const id = (key: string) => `offer-${key}`;

  const save = () => {
    if (update.isPending) return;
    if (Object.values(problems(form)).some(Boolean)) {
      setTried(true);
      return;
    }
    const patch = patchOf(offer, form, now);
    if (Object.keys(patch).length === 0) return onSaved();
    update.mutate(
      { id: offer.id, ...patch },
      {
        onSuccess: () => {
          toast.success(t("saved"));
          onSaved();
        },
        onError: (e) => toast.error(errorText(e), { duration: TOAST_MS.error }),
      },
    );
  };

  return (
    <>
      <ResponsiveDialogBody>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            id={id("price")}
            label={ts("price")}
            error={bad.price && ts(bad.price)}
          >
            <MoneyInput
              id={id("price")}
              value={form.price}
              bad={!!bad.price}
              onChange={set("price")}
            />
          </Field>
          <Field
            id={id("sale")}
            label={ts("salePrice")}
            optional
            error={bad.sale && ts(bad.sale)}
          >
            <MoneyInput
              id={id("sale")}
              value={form.sale}
              bad={!!bad.sale}
              onChange={set("sale")}
            />
          </Field>
          <Field id={id("ends")} label={ts("saleEnds")}>
            <ResponsiveSelect
              label={ts("saleEnds")}
              value={form.saleDays}
              onValueChange={set("saleDays")}
              options={[
                ...(offer.saleEndsAt
                  ? [
                      {
                        value: KEEP,
                        label: t("now", {
                          date: formatDayMonth(offer.saleEndsAt, locale),
                        }),
                      },
                    ]
                  : []),
                ...SALE_DAYS.map((days) => ({
                  value: String(days),
                  label: formatDayMonth(
                    new Date(now + days * DAY).toISOString(),
                    locale,
                  ),
                })),
              ]}
            />
          </Field>
          <Field
            id={id("stock")}
            label={ts("stock")}
            error={bad.stock && ts(bad.stock)}
          >
            <Input
              id={id("stock")}
              inputMode="numeric"
              autoComplete="off"
              value={form.stock}
              placeholder={formatNumber(0, locale)}
              aria-invalid={!!bad.stock}
              aria-describedby={bad.stock ? `${id("stock")}-error` : undefined}
              onChange={(e) => set("stock")(e.target.value)}
            />
          </Field>
          <Field id={id("warranty")} label={ts("warranty")}>
            <ResponsiveSelect
              label={ts("warranty")}
              value={form.warranty}
              onValueChange={set("warranty")}
              options={withValue(WARRANTY, offer.warrantyMonths).map(
                (months) => ({
                  value: String(months),
                  label: months
                    ? ts("months", { count: months })
                    : ts("noWarranty"),
                }),
              )}
            />
          </Field>
          <Field id={id("ships")} label={ts("shipsIn")}>
            <ResponsiveSelect
              label={ts("shipsIn")}
              value={form.ships}
              onValueChange={set("ships")}
              options={withValue(SHIPS_IN, offer.shipsInDays).map((days) => ({
                value: String(days),
                label: ts("days", { count: days }),
              }))}
            />
          </Field>
          <Field
            id={id("note")}
            label={ts("note")}
            optional
            className="sm:col-span-2"
          >
            <Input
              id={id("note")}
              value={form.note}
              maxLength={200}
              placeholder={ts("notePlaceholder")}
              onChange={(e) => set("note")(e.target.value)}
            />
          </Field>
        </div>
      </ResponsiveDialogBody>
      <ResponsiveDialogFooter>
        <Button size="lg" loading={update.isPending} onClick={save}>
          {t("save")}
        </Button>
      </ResponsiveDialogFooter>
    </>
  );
}
