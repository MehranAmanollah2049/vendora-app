"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useId } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { FieldError } from "~/components/field-error";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { useT } from "~/i18n/use-t";
import { ApiError } from "~/lib/api-client";
import { appUrl } from "~/lib/app-url";
import { useAddresses } from "~/modules/addresses/queries";
import {
  FieldLabel,
  TextField,
} from "~/modules/addresses/components/address-form";
import { CountrySelect } from "~/modules/addresses/components/country-select";
import { useMe } from "~/modules/auth/queries";
import { useErrorText } from "~/modules/auth/use-error-text";
import { Button } from "~/ui/button";
import { Textarea } from "~/ui/textarea";
import { TOAST_MS } from "~/ui/sonner";

import { useSendRequest } from "../queries";
import {
  sellerSchema,
  slugify,
  type SellerOutput,
  type SellerValues,
} from "../schemas";

type Props = { open: boolean; onOpenChange: (open: boolean) => void };

/** The seller request (PRD §4.23, boards `AccountSellerForm` and
 * `MobileAccountSellerForm`): a dialog, full screen on phones. */
export function SellerForm({ open, onOpenChange }: Props) {
  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} full>
      <ResponsiveDialogContent className="sm:max-w-[640px]">
        <Form onDone={() => onOpenChange(false)} />
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

const TYPES = ["individual", "company"] as const;
/** Where an API field error shows in the form. */
const FIELD_OF: Record<string, keyof SellerValues> = {
  "payload.storeName": "storeName",
  "payload.description": "description",
  "payload.contact.email": "email",
  "payload.contact.phone": "phone",
  "payload.address.country": "country",
  "payload.address.city": "city",
  "payload.address.line1": "line1",
};

/** Gone when the dialog closes, and what was written with it. */
function Form({ onDone }: { onDone: () => void }) {
  const t = useT("account.partner.form");
  const id = useId();
  const errorText = useErrorText();
  const send = useSendRequest();
  const me = useMe().data;
  const address = useAddresses().data?.[0];
  const {
    control,
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<SellerValues, unknown, SellerOutput>({
    resolver: zodResolver(sellerSchema),
    // What we know of them already: they only check it.
    defaultValues: {
      storeName: "",
      description: "",
      businessType: "individual",
      email: me?.email ?? "",
      phone: address?.phone ?? "",
      country: address?.country ?? "",
      city: address?.city ?? "",
      line1: "",
    },
  });
  const name = useWatch({ control, name: "storeName" });
  const link = new URL(appUrl(`/stores/${slugify(name) || t("slugHint")}`));

  const submit = handleSubmit(
    ({ storeName, description, businessType, email, phone, ...address }) => {
      if (send.isPending) return;
      send.mutate(
        {
          type: "seller",
          payload: {
            storeName,
            description,
            businessType,
            contact: { email, phone },
            address,
          },
        },
        {
          onSuccess: ({ status }) => {
            toast.success(t(status === "approved" ? "opened" : "sent"));
            onDone();
          },
          onError: (error) => {
            const wrong =
              error instanceof ApiError
                ? Object.keys(error.fieldErrors).flatMap(
                    (key) => FIELD_OF[key] ?? [],
                  )
                : [];
            for (const field of wrong) setError(field, {});
            if (wrong.length === 0) {
              toast.error(errorText(error), { duration: TOAST_MS.error });
            }
          },
        },
      );
    },
  );

  const errorOf = (field: keyof SellerValues) =>
    errors[field] ? t(`errors.${field}`) : undefined;
  const field = (name: "storeName" | "email" | "phone" | "city" | "line1") => ({
    label: t(name),
    error: errorOf(name),
    ...register(name),
  });

  return (
    <>
      <ResponsiveDialogHeader title={t("title")} description={t("text")} />
      <form
        noValidate
        onSubmit={(event) => void submit(event)}
        className="flex min-h-0 flex-1 flex-col"
      >
        <ResponsiveDialogBody className="max-sm:px-4 [&>*]:shrink-0">
          <div className="grid gap-4 sm:grid-cols-2 [&>*]:min-w-0">
            <div className="sm:col-span-2">
              <TextField
                {...field("storeName")}
                placeholder={t("storeNameHint")}
                maxLength={60}
                autoComplete="organization"
              />
              <p className="text-muted-foreground mt-1.5 text-[13px] wrap-anywhere">
                {t("link")}{" "}
                <b className="text-foreground font-semibold" dir="ltr">
                  {link.host}
                  {decodeURI(link.pathname)}
                </b>
              </p>
            </div>
            <div className="sm:col-span-2">
              <FieldLabel htmlFor={`${id}-description`}>
                {t("description")}
              </FieldLabel>
              <Textarea
                id={`${id}-description`}
                placeholder={t("descriptionHint")}
                maxLength={1000}
                aria-required
                aria-invalid={errors.description ? true : undefined}
                aria-describedby={
                  errors.description ? `${id}-description-error` : undefined
                }
                {...register("description")}
              />
              <FieldError
                id={`${id}-description-error`}
                message={errorOf("description")}
              />
            </div>
            <div className="sm:col-span-2">
              <p id={`${id}-type`} className="mb-1.5 text-sm font-semibold">
                {t("businessType")}
              </p>
              <Controller
                control={control}
                name="businessType"
                render={({ field: { value, onChange } }) => (
                  <div
                    role="group"
                    aria-labelledby={`${id}-type`}
                    className="flex gap-2"
                  >
                    {TYPES.map((type) => (
                      <Button
                        key={type}
                        variant="option"
                        size="sm"
                        className="rounded-full px-4"
                        aria-pressed={value === type}
                        onClick={() => onChange(type)}
                      >
                        {t(`types.${type}`)}
                      </Button>
                    ))}
                  </div>
                )}
              />
            </div>
            <TextField
              {...field("email")}
              type="email"
              dir="ltr"
              inputClassName="rtl:text-end"
              inputMode="email"
              autoComplete="email"
              maxLength={254}
            />
            <TextField
              {...field("phone")}
              type="tel"
              dir="ltr"
              inputClassName="rtl:text-end"
              autoComplete="tel"
              maxLength={30}
            />
            <div>
              <FieldLabel htmlFor={`${id}-country`}>{t("country")}</FieldLabel>
              <Controller
                control={control}
                name="country"
                render={({ field: { ref, value, onChange } }) => (
                  <CountrySelect
                    ref={ref}
                    id={`${id}-country`}
                    value={value}
                    onChange={onChange}
                    invalid={!!errors.country}
                    errorId={`${id}-country-error`}
                  />
                )}
              />
              <FieldError
                id={`${id}-country-error`}
                message={errorOf("country")}
              />
            </div>
            <TextField
              {...field("city")}
              autoComplete="address-level2"
              maxLength={80}
            />
            <TextField
              {...field("line1")}
              className="sm:col-span-2"
              autoComplete="street-address"
              maxLength={200}
            />
          </div>
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter confirm>
          <Button type="submit" size="lg" loading={send.isPending}>
            {t("send")}
          </Button>
          <Button
            variant="secondary"
            size="lg"
            onClick={onDone}
            className="max-sm:hidden"
          >
            {t("cancel")}
          </Button>
        </ResponsiveDialogFooter>
      </form>
    </>
  );
}
