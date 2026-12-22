"use client";

import {
  Briefcase01Icon,
  Home01Icon,
  Location01Icon,
} from "@hugeicons/core-free-icons";
import { zodResolver } from "@hookform/resolvers/zod";
import { useId, useState, type ComponentProps } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { Collapse } from "~/components/collapse";
import { FieldError } from "~/components/field-error";
import { CheckRow } from "~/components/filter-controls";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { useT } from "~/i18n/use-t";
import { ApiError } from "~/lib/api-client";
import { cn } from "~/lib/utils";
import { useMe } from "~/modules/auth/queries";
import { useErrorText } from "~/modules/auth/use-error-text";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Input } from "~/ui/input";
import { Ripple } from "~/ui/ripple";
import { TOAST_MS } from "~/ui/sonner";

import { useAddresses, useSaveAddress } from "../queries";
import {
  addressSchema,
  type AddressOutput,
  type AddressValues,
} from "../schemas";
import type { Address, Place, Point } from "../types";
import { CountrySelect } from "./country-select";
import { MapPicker } from "./map-picker";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The one to edit; a new one without it. */
  address?: Address;
  onSaved?: (address: Address) => void;
};

/** Adds or edits an address (PRD §4.22, boards `CheckoutNewAddress` and
 * `MobileCheckoutNewAddress`): a dialog, full screen on phones. */
export function AddressForm({ open, onOpenChange, ...props }: Props) {
  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} full>
      <ResponsiveDialogContent className="sm:max-w-[640px]">
        <Form {...props} onDone={() => onOpenChange(false)} />
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

const LABELS = [
  { value: "Home", key: "home", icon: Home01Icon },
  { value: "Work", key: "work", icon: Briefcase01Icon },
  { value: "", key: "other", icon: Location01Icon },
] as const;
const isPreset = (label: string) => label === "Home" || label === "Work";

/** Gone when the dialog closes, and what was written with it. */
function Form({
  address,
  onSaved,
  onDone,
}: Omit<Props, "open" | "onOpenChange"> & { onDone: () => void }) {
  const t = useT();
  const id = useId();
  const errorText = useErrorText();
  const save = useSaveAddress();
  const me = useMe().data;
  const others = useAddresses().data ?? [];
  const {
    control,
    register,
    handleSubmit,
    setValue,
    setError,
    clearErrors,
    formState: { errors },
  } = useForm<AddressValues, unknown, AddressOutput>({
    resolver: zodResolver(addressSchema),
    defaultValues: {
      location: address?.location ?? null,
      label: address?.label === "Other" ? "" : (address?.label ?? "Home"),
      recipientName: address?.recipientName ?? me?.name ?? "",
      phone: address?.phone ?? "",
      country: address?.country ?? others[0]?.country ?? "",
      city: address?.city ?? "",
      postalCode: address?.postalCode ?? "",
      line1: address?.line1 ?? "",
      line2: address?.line2 ?? "",
      isDefault: address?.isDefault ?? others.length === 0,
    },
  });
  const label = useWatch({ control, name: "label" });
  // The own word stays there while the field folds away.
  const [own, setOwn] = useState(isPreset(label) ? "" : label);

  function fill(point: Point, place?: Place) {
    setValue("location", point);
    clearErrors("location");
    if (!place) return;
    for (const field of ["country", "city", "line1", "postalCode"] as const) {
      // What the map doesn't know stays as written.
      const known = place[field];
      if (!known) continue;
      setValue(field, known);
      clearErrors(field);
    }
  }

  const submit = handleSubmit(({ location, ...values }) => {
    if (save.isPending || !location) return;
    save.mutate(
      { id: address?.id, location, ...values },
      {
        onSuccess: (saved) => {
          toast.success(t("address.saved"));
          onSaved?.(saved);
          onDone();
        },
        onError: (error) => {
          const wrong =
            error instanceof ApiError ? Object.keys(error.fieldErrors) : [];
          for (const field of wrong) {
            setError(field.split(".")[0] as keyof AddressValues, {});
          }
          if (wrong.length === 0) {
            toast.error(errorText(error), { duration: TOAST_MS.error });
          }
        },
      },
    );
  });

  const errorOf = (name: keyof AddressValues) =>
    errors[name] && name in ERRORS ? t(`address.errors.${name}`) : undefined;
  const field = (name: TextFieldName) => ({
    label: t(`address.${name}`),
    placeholder: t(`address.${name}Hint`),
    error: errorOf(name),
    ...register(name),
  });

  return (
    <>
      <ResponsiveDialogHeader
        title={t(address ? "address.edit" : "address.new")}
      />
      <form
        noValidate
        onSubmit={(event) => void submit(event)}
        className="flex min-h-0 flex-1 flex-col"
      >
        <ResponsiveDialogBody className="gap-[18px] max-sm:px-4 [&>*]:shrink-0">
          <Controller
            control={control}
            name="location"
            render={({ field: { ref, value } }) => (
              <div>
                <MapPicker
                  ref={ref}
                  point={value}
                  near={others[0]?.location}
                  invalid={!!errors.location}
                  errorId={`${id}-location`}
                  onPick={fill}
                />
                <FieldError
                  id={`${id}-location`}
                  message={errorOf("location")}
                />
              </div>
            )}
          />
          <div>
            <p id={`${id}-label`} className="mb-2 text-sm font-semibold">
              {t("address.label")}
            </p>
            <div
              role="group"
              aria-labelledby={`${id}-label`}
              className="flex gap-2"
            >
              {LABELS.map(({ value, key, icon }) => {
                const on = value === "" ? !isPreset(label) : label === value;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setValue("label", value || own)}
                    className={cn(
                      "focus-visible:ring-ring relative flex h-10 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-[background-color,border-color,color] duration-200 outline-none focus-visible:ring-2 sm:h-[38px]",
                      on
                        ? "border-brand bg-brand-soft text-link"
                        : "border-badge-border text-ink-hover hover:bg-muted",
                    )}
                  >
                    <Ripple />
                    <Icon icon={icon} size={16} />
                    {t(`delivery.${key}`)}
                  </button>
                );
              })}
            </div>
            <Collapse show={!isPreset(label)}>
              <div className="pt-2.5">
                <Input
                  aria-label={t("address.ownLabel")}
                  placeholder={t("address.ownLabel")}
                  maxLength={40}
                  value={own}
                  onChange={(event) => {
                    setOwn(event.target.value);
                    setValue("label", event.target.value);
                  }}
                />
              </div>
            </Collapse>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 [&>*]:min-w-0">
            <TextField
              {...field("recipientName")}
              className="sm:col-span-2"
              autoComplete="name"
              maxLength={80}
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
              <FieldLabel htmlFor={`${id}-country`}>
                {t("address.country")}
              </FieldLabel>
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
              {...field("postalCode")}
              optional
              autoComplete="postal-code"
              maxLength={20}
            />
            <TextField
              {...field("line1")}
              className="sm:col-span-2"
              autoComplete="address-line1"
              maxLength={200}
            />
            <TextField
              {...field("line2")}
              optional
              className="sm:col-span-2"
              autoComplete="address-line2"
              maxLength={200}
            />
          </div>
          <Controller
            control={control}
            name="isDefault"
            render={({ field: { value, onChange } }) => (
              <CheckRow
                label={t("address.useAsDefault")}
                checked={value}
                onChange={onChange}
              />
            )}
          />
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter confirm>
          <Button type="submit" size="lg" loading={save.isPending}>
            {t("address.save")}
          </Button>
          <Button
            variant="secondary"
            size="lg"
            onClick={onDone}
            className="max-sm:hidden"
          >
            {t("address.cancel")}
          </Button>
        </ResponsiveDialogFooter>
      </form>
    </>
  );
}

/** The fields that can be wrong; the others are free. */
const ERRORS = {
  location: true,
  recipientName: true,
  phone: true,
  country: true,
  city: true,
  line1: true,
};
type TextFieldName =
  "recipientName" | "phone" | "city" | "postalCode" | "line1" | "line2";

export function FieldLabel({
  optional = false,
  children,
  ...props
}: ComponentProps<"label"> & { optional?: boolean }) {
  const t = useT("address");
  return (
    <label className="mb-1.5 block text-sm font-semibold" {...props}>
      {children}
      {optional && (
        <span className="text-faint font-normal"> {t("optional")}</span>
      )}
    </label>
  );
}

export function TextField({
  label,
  error,
  optional,
  className,
  inputClassName,
  ...props
}: {
  label: string;
  error?: string;
  optional?: boolean;
  inputClassName?: string;
} & ComponentProps<"input">) {
  const id = useId();
  return (
    <div className={className}>
      <FieldLabel htmlFor={id} optional={optional}>
        {label}
      </FieldLabel>
      <Input
        id={id}
        aria-required={!optional}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={inputClassName}
        {...props}
      />
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}
