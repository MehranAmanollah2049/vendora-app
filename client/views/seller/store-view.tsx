"use client";

import {
  ArrowUpRight01Icon,
  Copy01Icon,
  Settings02Icon,
} from "@hugeicons/core-free-icons";
import { useId, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { EmptyState } from "~/components/empty-state";
import { FieldError } from "~/components/field-error";
import { ImageUpload } from "~/components/image-upload";
import { L10nFields } from "~/components/l10n-field";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { Swap } from "~/components/swap";
import { useHydrated } from "~/hooks/use-hydrated";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { ApiError } from "~/lib/api-client";
import { appUrl } from "~/lib/app-url";
import { cn } from "~/lib/utils";
import {
  FieldLabel,
  TextField,
} from "~/modules/addresses/components/address-form";
import { CountrySelect } from "~/modules/addresses/components/country-select";
import { useErrorText } from "~/modules/auth/use-error-text";
import { StoreLogo } from "~/modules/stores/components/store-logo";
import { copy } from "~/modules/orders/components/shipment-steps";
import {
  translateAll,
  useSaveStore,
  useStoreSettings,
} from "~/modules/seller/queries";
import type { StoreSettings } from "~/modules/seller/types";
import { Button, buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Skeleton } from "~/ui/skeleton";
import { TOAST_MS } from "~/ui/sonner";
import { PanelPage } from "~/widgets/account-shell/panel-page";

import { PANEL } from "./sell-search-view";
import {
  FIELD_OF,
  formOf,
  patchOf,
  problems,
  withE164,
  type StoreField,
  type StoreForm,
} from "./store-form";

const TYPES = ["individual", "company"] as const;
export const RETURNS = [0, 7, 14, 30] as const;
const BODY = "flex flex-col gap-5 px-4 pt-3 pb-5 md:p-5";
const CHIP = "rounded-full px-4";
/** No grey band above the first section on phones, as on Profile. */
const FIRST = "max-md:first:border-t-0";

/**
 * Store settings (PRD §12.7, boards `SellerStore`, `MobileSellerStore`): the
 * store, its description in every language, contact and address. "Save
 * changes" sits in the title row (phones: the app bar's Save), enabled only
 * when something changed; it sends only what changed.
 */
export function SellerStoreView() {
  const t = useT("seller.store");
  const errorText = useErrorText();
  const hydrated = useHydrated();
  const query = useStoreSettings();
  const store = query.data;
  const save = useSaveStore();
  // `null` until the first edit: the form is the saved store till then.
  const [draft, setDraft] = useState<StoreForm | null>(null);
  const [tried, setTried] = useState(false);
  const [refused, setRefused] = useState<Partial<Record<StoreField, string>>>(
    {},
  );
  // Name and logo are saved by the card's dialog, never by this form.
  const form = store && {
    ...(draft ?? formOf(store)),
    name: store.name,
    logo: formOf(store).logo,
  };
  const patch = store && form ? patchOf(store, form) : {};
  const dirty = Object.keys(patch).length > 0;
  const bad = problems(patch);

  const edit = (change: Partial<StoreForm>) => {
    if (!form) return;
    setDraft({ ...form, ...change });
    setRefused((r) => {
      const next = { ...r };
      for (const key of Object.keys(change)) delete next[key as StoreField];
      return next;
    });
  };
  const errorOf = (field: StoreField) =>
    refused[field] ??
    (tried && bad.includes(field) ? t(`errors.${field}`) : undefined);

  const onSave = () => {
    if (!dirty || save.isPending) return;
    if (bad.length) {
      setTried(true);
      return;
    }
    save.mutate(withE164(patch), {
      onSuccess: () => {
        setDraft(null);
        setTried(false);
        toast.success(t("saved"));
      },
      onError: (error) => {
        const fields = error instanceof ApiError ? error.fieldErrors : {};
        const wrong = Object.fromEntries(
          Object.keys(fields).flatMap((key) =>
            FIELD_OF[key]
              ? [
                  [
                    FIELD_OF[key],
                    error instanceof ApiError && error.status === 409
                      ? t("errors.nameTaken")
                      : t(`errors.${FIELD_OF[key]}`),
                  ],
                ]
              : [],
          ),
        );
        setRefused(wrong);
        if (Object.keys(wrong).length === 0)
          toast.error(errorText(error), { duration: TOAST_MS.error });
      },
    });
  };

  const saveProps = {
    disabled: !hydrated || !dirty,
    loading: save.isPending,
    onClick: onSave,
  };
  const href = store ? `/stores/${store.slug}` : undefined;

  return (
    <PanelPage
      title={t("title")}
      back="/seller"
      heading={
        <div className="flex items-start justify-between gap-4 max-md:hidden">
          <div>
            <h1 className="text-[26px] font-bold">{t("title")}</h1>
            <p className="text-muted-foreground mt-1 text-sm">{t("intro")}</p>
          </div>
          <div className="flex shrink-0 gap-2">
            {href ? (
              <Link
                href={href}
                className={buttonVariants({ variant: "secondary" })}
              >
                <Icon icon={ArrowUpRight01Icon} className="rtl:-scale-x-100" />
                {t("viewStore")}
              </Link>
            ) : (
              <Skeleton className="h-11 w-40 rounded-xl" />
            )}
            <Button {...saveProps}>{t("save")}</Button>
          </div>
        </div>
      }
      action={
        <Button variant="ghost" size="sm" className="me-1" {...saveProps}>
          {t("saveShort")}
        </Button>
      }
    >
      <Swap
        id={form ? "ready" : query.isError ? "error" : "loading"}
        className="flex flex-col md:gap-5 md:pt-5"
      >
        {store && form ? (
          <Fields store={store} form={form} edit={edit} errorOf={errorOf} />
        ) : query.isError ? (
          <section className={PANEL}>
            <EmptyState
              size="sm"
              icon={Settings02Icon}
              title={t("loadFailed")}
              action={
                <Button
                  variant="secondary"
                  loading={query.isFetching}
                  onClick={() => void query.refetch()}
                >
                  {t("retry")}
                </Button>
              }
            />
          </section>
        ) : (
          <StoreSkeleton />
        )}
      </Swap>
    </PanelPage>
  );
}

export function Panel({
  title,
  line,
  action,
  children,
  className,
  headClassName,
}: {
  title: string;
  line: string;
  /** At the end of the title row, on desktop only: phones put it in the
   * body. */
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  headClassName?: string;
}) {
  return (
    <section aria-label={title} className={cn(PANEL, FIRST, className)}>
      <div
        className={cn(
          "md:border-border flex items-center gap-4 px-4 pt-4 pb-1 md:min-h-[60px] md:border-b md:px-5 md:py-4",
          headClassName,
        )}
      >
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 md:gap-1">
          <h2 className="text-[15px] font-bold md:text-[17px]">{title}</h2>
          <p className="text-muted-foreground text-[13px] leading-[1.45]">
            {line}
          </p>
        </div>
        {action && <div className="shrink-0 max-md:hidden">{action}</div>}
      </div>
      <div className={BODY}>{children}</div>
    </section>
  );
}

/** A row of chips that pick one value. */
export function Chips<T extends string | number>({
  label,
  hint,
  options,
  value,
  onChange,
  name,
}: {
  label: string;
  hint?: string;
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
  name: (value: T) => string;
}) {
  const id = useId();
  return (
    <div className="flex flex-col">
      <p id={id} className="mb-1.5 text-sm font-semibold">
        {label}
      </p>
      <div role="group" aria-labelledby={id} className="flex flex-wrap gap-2">
        {options.map((option) => (
          <Button
            key={option}
            variant="option"
            size="sm"
            className={CHIP}
            aria-pressed={value === option}
            onClick={() => onChange(option)}
          >
            {name(option)}
          </Button>
        ))}
      </div>
      {hint && (
        <p className="text-muted-foreground mt-2 text-[13px] leading-[1.45]">
          {hint}
        </p>
      )}
    </div>
  );
}

function Fields({
  store,
  form,
  edit,
  errorOf,
}: {
  store: StoreSettings;
  form: StoreForm;
  edit: (change: Partial<StoreForm>) => void;
  errorOf: (field: StoreField) => string | undefined;
}) {
  const t = useT("seller.store");
  const tt = useT("account.partner.form.types");
  const tn = useT("seller.new.description");
  const errorText = useErrorText();
  const id = useId();
  const text = (
    field: "email" | "phone" | "city" | "line1",
    more: object = {},
  ) => ({
    label: t(field),
    value: form[field],
    error: errorOf(field),
    onChange: (event: { target: { value: string } }) =>
      edit({ [field]: event.target.value }),
    ...more,
  });

  return (
    <>
      <StoreCard store={store} />
      <Panel title={t("storePanel")} line={t("storeLine")}>
        <Chips
          label={t("businessType")}
          options={TYPES}
          value={form.businessType}
          onChange={(businessType) => edit({ businessType })}
          name={(type) => tt(type)}
        />
        <Chips
          label={t("returns")}
          hint={t("returnsHint")}
          options={RETURNS}
          value={form.returnDays}
          onChange={(returnDays) => edit({ returnDays })}
          name={(days) =>
            days === 0 ? t("noReturns") : t("days", { count: days })
          }
        />
      </Panel>

      <Panel
        title={t("descriptionPanel")}
        line={t("descriptionLine")}
        className="relative"
        headClassName="max-md:pe-40"
      >
        <L10nFields
          actionClassName="max-md:absolute max-md:end-4 max-md:top-4"
          fields={[
            {
              key: "description",
              label: t("descriptionLabel"),
              multiline: true,
              maxLength: 1000,
              error: errorOf("description"),
            },
          ]}
          value={{ description: form.description }}
          onChange={(_key, locale, value) =>
            edit({ description: { ...form.description, [locale]: value } })
          }
          onTranslate={async () => {
            try {
              const out = await translateAll({
                description: form.description.en.trim(),
              });
              edit({
                description: {
                  ...form.description,
                  fa: out.fa.description,
                  ar: out.ar.description,
                  ckb: out.ckb.description,
                },
              });
              return true;
            } catch (error) {
              toast.error(
                error instanceof ApiError &&
                  error.code === "TRANSLATION_UNAVAILABLE"
                  ? tn("busy")
                  : errorText(error),
                { duration: TOAST_MS.error },
              );
              return false;
            }
          }}
        />
      </Panel>

      <Panel title={t("contactPanel")} line={t("contactLine")}>
        <div className="grid gap-5 md:grid-cols-2 [&>*]:min-w-0">
          <TextField
            {...text("email", {
              type: "email",
              dir: "ltr",
              inputClassName: "rtl:text-end",
              inputMode: "email",
              autoComplete: "email",
              maxLength: 254,
            })}
          />
          <TextField
            {...text("phone", {
              type: "tel",
              dir: "ltr",
              inputClassName: "rtl:text-end",
              autoComplete: "tel",
              maxLength: 30,
            })}
          />
        </div>
        <div className="grid gap-5 md:grid-cols-3 [&>*]:min-w-0">
          <div>
            <FieldLabel htmlFor={`${id}-country`}>{t("country")}</FieldLabel>
            <CountrySelect
              id={`${id}-country`}
              value={form.country}
              onChange={(country) => edit({ country })}
              invalid={!!errorOf("country")}
              errorId={`${id}-country-error`}
            />
            <FieldError
              id={`${id}-country-error`}
              message={errorOf("country")}
            />
          </div>
          <TextField
            {...text("city", { autoComplete: "address-level2", maxLength: 80 })}
          />
          <TextField
            {...text("line1", {
              autoComplete: "street-address",
              maxLength: 200,
            })}
          />
        </div>
      </Panel>
    </>
  );
}

/** The store as buyers see it, like the Profile card: logo, name, link. */
function StoreCard({ store }: { store: StoreSettings }) {
  const t = useT("seller.store");
  const [open, setOpen] = useState(false);
  const link = new URL(appUrl(`/stores/${store.slug}`));
  const logo = { ...store, isPlatform: false };
  return (
    <section aria-label={store.name} className={cn(PANEL, FIRST)}>
      <div className="flex items-center gap-3.5 p-4 md:gap-4 md:p-5">
        <span className="md:hidden">
          <StoreLogo store={logo} size={56} />
        </span>
        <span className="max-md:hidden">
          <StoreLogo store={logo} size={72} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="font-display truncate text-[17px] font-bold">
            {store.name}
          </span>
          <span className="text-muted-foreground flex min-w-0 items-center gap-0.5 text-[13px]">
            <bdi dir="ltr" className="min-w-0 truncate">
              {link.host}
              {link.pathname}
            </bdi>
            <Button
              variant="icon"
              className="-my-2.5 size-9 shrink-0"
              aria-label={t("copyLink")}
              onClick={() =>
                void copy(link.toString()).then(
                  (ok) => ok && toast.success(t("linkCopied")),
                )
              }
            >
              <Icon icon={Copy01Icon} size={16} />
            </Button>
          </span>
        </span>
        <Button
          variant="secondary"
          size="sm"
          className="h-[34px] shrink-0"
          onClick={() => setOpen(true)}
        >
          {t("editStore")}
        </Button>
      </div>
      <EditStoreDialog store={store} open={open} onOpenChange={setOpen} />
    </section>
  );
}

/** Logo and name, saved on their own (`PATCH /seller/store`). */
function EditStoreDialog({
  store,
  open,
  onOpenChange,
}: {
  store: StoreSettings;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useT("seller.store");
  const errorText = useErrorText();
  const save = useSaveStore();
  const saved = formOf(store);
  const [name, setName] = useState(store.name);
  const [logo, setLogo] = useState(saved.logo);
  const [error, setError] = useState<string>();
  const patch = patchOf(store, { ...saved, name, logo });
  const dirty = Object.keys(patch).length > 0;

  const onSave = () => {
    if (!dirty || save.isPending) return;
    if (problems(patch).length) {
      setError(t("errors.name"));
      return;
    }
    save.mutate(patch, {
      onSuccess: () => {
        onOpenChange(false);
        toast.success(t("saved"));
      },
      onError: (e) => {
        if (e instanceof ApiError && e.fieldErrors.name)
          setError(t(e.status === 409 ? "errors.nameTaken" : "errors.name"));
        else toast.error(errorText(e), { duration: TOAST_MS.error });
      },
    });
  };

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={(isOpen) => {
        if (isOpen) return;
        setName(store.name);
        setLogo(saved.logo);
        setError(undefined);
      }}
    >
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader title={t("editStore")} />
        <ResponsiveDialogBody>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold">
              {t("logo")}
              <span className="text-faint font-normal"> {t("optional")}</span>
            </span>
            <ImageUpload value={logo} onChange={setLogo} label={t("logo")} />
          </div>
          <div>
            <TextField
              label={t("name")}
              value={name}
              error={error}
              onChange={(event) => {
                setName(event.target.value);
                setError(undefined);
              }}
              maxLength={60}
              autoComplete="organization"
            />
            <p className="text-muted-foreground mt-1.5 text-[13px] leading-[1.45]">
              {t("linkHint")}
            </p>
          </div>
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter>
          <Button
            size="lg"
            onClick={onSave}
            disabled={!dirty}
            loading={save.isPending}
          >
            {t("saveShort")}
          </Button>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

const FieldSkeleton = ({ className }: { className?: string }) => (
  <div className={cn("flex flex-col gap-2", className)}>
    <Skeleton className="h-3.5 w-24" />
    <Skeleton className="h-11 rounded-xl" />
  </div>
);

/** The three panels with their fields. */
function StoreSkeleton() {
  const head = (
    <div className="md:border-border flex flex-col gap-2 px-4 pt-4 pb-1 md:min-h-[60px] md:border-b md:px-5 md:py-4">
      <Skeleton className="h-4 w-32" />
      <Skeleton className="h-3 w-56" />
    </div>
  );
  return (
    <div aria-hidden className="flex flex-col md:gap-5">
      <div className={cn(PANEL, FIRST)}>
        <div className="flex items-center gap-3.5 p-4 md:gap-4 md:p-5">
          <Skeleton className="size-14 rounded-2xl md:size-[72px] md:rounded-[20px]" />
          <span className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-3 w-52" />
          </span>
          <Skeleton className="h-[34px] w-24 rounded-lg" />
        </div>
      </div>
      <div className={PANEL}>
        {head}
        <div className={BODY}>
          {[2, 4].map((n) => (
            <div key={n} className="flex flex-col gap-2">
              <Skeleton className="h-3.5 w-24" />
              <div className="flex gap-2">
                {Array.from({ length: n }, (_, i) => (
                  <Skeleton key={i} className="h-9 w-24 rounded-full" />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className={PANEL}>
        {head}
        <div className={BODY}>
          <Skeleton className="h-10 w-full rounded-lg md:w-80" />
          <FieldSkeleton />
          <Skeleton className="h-32 rounded-xl" />
        </div>
      </div>
      <div className={PANEL}>
        {head}
        <div className={cn(BODY, "md:grid md:grid-cols-2")}>
          <FieldSkeleton />
          <FieldSkeleton />
        </div>
      </div>
    </div>
  );
}
