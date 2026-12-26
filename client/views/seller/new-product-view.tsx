"use client";

import { useLocale } from "next-intl";
import { Alert02Icon, PackageIcon } from "@hugeicons/core-free-icons";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { EmptyState } from "~/components/empty-state";
import { FieldError } from "~/components/field-error";
import { Swap } from "~/components/swap";
import { ADMIN_NAV, SELLER_NAV } from "~/config/nav";
import { Link, useRouter } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import type { Locale } from "~/i18n/routing";
import { ApiError } from "~/lib/api-client";
import { formatNumber } from "~/lib/numbers";
import { cn } from "~/lib/utils";
import { useErrorText } from "~/modules/auth/use-error-text";
import {
  useCategoryForm,
  useCheckProduct,
  useCreateProduct,
  useEditableSubmission,
  useResubmitProduct,
} from "~/modules/seller/queries";
import type { ProductHead } from "~/modules/seller/types";
import { Button, buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Skeleton } from "~/ui/skeleton";
import { TOAST_MS } from "~/ui/sonner";
import { PanelPage } from "~/widgets/account-shell/panel-page";

import {
  draftOf,
  EMPTY_DRAFT,
  STEPS,
  stepOfField,
  stepProblem,
  toBody,
  type Draft,
} from "./new-product-draft";
import {
  CategoryStep,
  DescriptionStep,
  DetailsStep,
  OffersStep,
  PhotosStep,
  ReviewStep,
  VariantsStep,
} from "./new-product-steps";
import { PANEL } from "./sell-search-view";

const KEYS = [
  "category",
  "details",
  "colors",
  "photos",
  "description",
  "offers",
  "review",
] as const;

/**
 * "Create a new product" (PRD §4.1, §12.7, boards `SellerNewProduct`,
 * `MobileSellerNewProduct`): seven steps in one panel (category, details,
 * colors / variants, photos, description, offers, review with the duplicate
 * check), Back and Continue under it on desktop and in a fixed bottom bar on
 * phones. The product is sent "In review"; admins decide (10C).
 */
export function NewProductView({
  editId,
  admin = false,
}: {
  editId?: string;
  /** The admin panel's "Add a product": live at once with Vendora's offers
   * (PRD §4.1, D26). */
  admin?: boolean;
}) {
  return editId ? <EditSubmission id={editId} /> : <Wizard admin={admin} />;
}

/**
 * "Edit and send again" (PRD §12.7, board `SellerProducts`): a pending or
 * rejected submission opens in the wizard on its review step, with the
 * reason it was rejected; sending it puts it back in review.
 */
function EditSubmission({ id }: { id: string }) {
  const t = useT("seller.new");
  const sub = useEditableSubmission(id);
  const form = useCategoryForm(sub.data?.category ?? null);
  const editable =
    sub.data?.status === "pending" || sub.data?.status === "rejected";
  const state =
    sub.isError || form.isError || (sub.data && !editable)
      ? "gone"
      : sub.data && form.data
        ? "ready"
        : "loading";
  return (
    <Swap id={state}>
      {state === "ready" ? (
        <Wizard
          initial={draftOf(sub.data!, form.data!)}
          edit={{ id, reason: sub.data!.reason }}
        />
      ) : (
        <PanelPage title={t("editTitle")} back={SELLER_NAV.products.href}>
          {state === "gone" ? (
            <EmptyState
              icon={PackageIcon}
              title={t("notEditable")}
              description={t("notEditableText")}
              action={
                <Link
                  href={SELLER_NAV.products.href}
                  className={buttonVariants({ variant: "secondary" })}
                >
                  {t("toProducts")}
                </Link>
              }
            />
          ) : (
            <div aria-hidden className="flex flex-col gap-4 p-4 md:mt-5 md:p-0">
              <Skeleton className="h-11 rounded-xl" />
              <Skeleton className="h-80 rounded-2xl" />
            </div>
          )}
        </PanelPage>
      )}
    </Swap>
  );
}

function Wizard({
  initial = EMPTY_DRAFT,
  edit,
  admin = false,
}: {
  initial?: Draft;
  admin?: boolean;
  /** Sending it again: the submission and why it was rejected. */
  edit?: { id: string; reason: string | null };
}) {
  const t = useT("seller.new");
  const errorText = useErrorText();
  const router = useRouter();
  const locale = useLocale() as Locale;
  const [draft, setDraft] = useState<Draft>(initial);
  const [step, setStep] = useState(edit ? STEPS : 1);
  const [tried, setTried] = useState(false);
  const [duplicates, setDuplicates] = useState<ProductHead[]>();
  const { data: form, isPending: formPending } = useCategoryForm(
    draft.category,
    admin,
  );
  const check = useCheckProduct(admin);
  const create = useCreateProduct(admin);
  const resubmit = useResubmitProduct(edit?.id ?? "");
  const send = edit ? resubmit : create;
  const home = admin
    ? ADMIN_NAV.products.href
    : edit
      ? SELLER_NAV.products.href
      : SELLER_NAV.sell.href;

  const update = (patch: Partial<Draft>) =>
    setDraft((d) => ({ ...d, ...patch }));
  const sizes = !!form?.axes.some((a) => a.type !== "color");
  const name = (i: number) =>
    i === 2 && sizes ? t("steps.variants") : t(`steps.${KEYS[i]}`);
  const problem = stepProblem(step, draft, form, duplicates?.length ?? 0);
  // Steps 2, 3 and 6 need the category's form.
  const waiting =
    (step >= 2 && step <= 6 && formPending) ||
    (step === STEPS && !duplicates) ||
    send.isPending;

  /** A server field error: back to its step. */
  const onServerError = (error: unknown) => {
    if (error instanceof ApiError && error.code === "POSSIBLE_DUPLICATE") {
      setDuplicates(
        (error.details?.possibleDuplicates as ProductHead[] | undefined) ?? [],
      );
      return;
    }
    const field =
      error instanceof ApiError && Object.keys(error.fieldErrors)[0];
    if (field) {
      setStep(stepOfField(field));
      setTried(true);
    }
    toast.error(field ? t("errors.fixStep") : errorText(error), {
      duration: TOAST_MS.error,
    });
  };

  /** The duplicate check of the review step. */
  const checkDuplicates = () => {
    if (!form) return;
    setDuplicates(undefined);
    check.mutate(toBody(form, draft), {
      onSuccess: setDuplicates,
      onError: (error) => {
        setStep(STEPS - 1);
        onServerError(error);
      },
    });
  };
  // A submission opens on the review step: check it once.
  const opened = useRef(false);
  useEffect(() => {
    if (!edit || !form || opened.current) return;
    opened.current = true;
    checkDuplicates();
  });

  const goTo = (next: number) => {
    setStep(next);
    setTried(false);
    if (next === STEPS) checkDuplicates();
  };

  const next = () => {
    if (waiting) return;
    if (problem) {
      setTried(true);
      return;
    }
    if (step < STEPS) {
      goTo(step + 1);
      return;
    }
    send.mutate(toBody(form!, draft), {
      onSuccess: ({ status }) => {
        // An admin's own store's goes live at once too (PRD §1.1).
        toast.success(
          t(admin ? "published" : status === "approved" ? "live" : "sent"),
        );
        router.push(home);
      },
      onError: onServerError,
    });
  };

  const back =
    step === 1 ? (
      <Link
        href={home}
        className={buttonVariants({ variant: "secondary", size: "lg" })}
      >
        {t("cancel")}
      </Link>
    ) : (
      <Button
        type="button"
        variant="secondary"
        size="lg"
        onClick={() => goTo(step - 1)}
      >
        {t("back")}
      </Button>
    );
  const forward = (
    <Button
      type="button"
      size="lg"
      loading={waiting && step === STEPS}
      onClick={next}
    >
      {step === STEPS ? t(admin ? "publish" : "send") : t("continue")}
    </Button>
  );

  return (
    <PanelPage
      title={t(edit ? "editTitle" : "title")}
      back={home}
      heading={
        <div className="max-md:hidden">
          <h1 className="text-[26px] font-bold">
            {t(edit ? "editTitle" : "title")}
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">
            {t("stepOf", { n: step, total: STEPS })}
          </p>
        </div>
      }
    >
      {edit?.reason && (
        <p className="bg-brand-soft text-link-hover mx-4 mt-3.5 flex items-start gap-2 rounded-xl px-3 py-2.5 text-[13px] leading-normal md:mx-0 md:mt-5">
          <Icon icon={Alert02Icon} size={16} className="mt-0.5 shrink-0" />
          <span>
            <b className="font-semibold">{t("rejectedBecause")}</b>{" "}
            {edit.reason}
          </span>
        </p>
      )}
      <ol
        aria-label={t("stepsLabel")}
        className="flex gap-1 px-4 pt-3.5 pb-1 md:mt-5 md:grid md:grid-cols-7 md:gap-1.5 md:px-0 md:pt-0 md:pb-0"
      >
        {KEYS.map((key, i) => {
          const n = i + 1;
          const state = n < step ? "done" : n === step ? "on" : "next";
          return (
            <li
              key={key}
              aria-current={state === "on" ? "step" : undefined}
              className="min-w-0 flex-1"
            >
              <button
                type="button"
                disabled={state !== "done"}
                onClick={() => goTo(n)}
                aria-label={name(i)}
                className={cn(
                  "group/st flex w-full items-center gap-2 text-start text-[13px] font-medium transition-colors duration-200 md:h-11 md:border-b-2 md:px-2.5",
                  "max-md:before:h-1 max-md:before:flex-1 max-md:before:rounded-full max-md:before:transition-colors max-md:before:duration-200",
                  state === "done" &&
                    "md:border-foreground text-ink-hover hover:text-foreground max-md:before:bg-foreground cursor-pointer",
                  state === "on" &&
                    "md:border-brand text-foreground max-md:before:bg-brand font-semibold",
                  state === "next" &&
                    "md:border-border text-faint max-md:before:bg-border",
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "pill-center size-[22px] shrink-0 rounded-md text-xs font-bold transition-colors duration-200 max-md:hidden",
                    state === "done" && "bg-foreground text-background",
                    state === "on" && "bg-brand text-brand-foreground",
                    state === "next" && "bg-muted text-muted-foreground",
                  )}
                >
                  {formatNumber(n, locale)}
                </span>
                <span className="truncate max-md:hidden">{name(i)}</span>
              </button>
            </li>
          );
        })}
      </ol>

      <section
        aria-labelledby="wizard-title"
        className={cn(
          PANEL,
          "max-md:border-t-0 max-md:pb-[calc(84px+env(safe-area-inset-bottom))] md:mt-4",
        )}
      >
        <div className="md:border-border flex flex-col gap-[3px] px-4 pt-4 pb-1 md:border-b md:px-5 md:py-4">
          <h2 id="wizard-title" className="text-[17px] font-bold">
            {t(`titles.${KEYS[step - 1]}${step === 3 && sizes ? "Sizes" : ""}`)}
          </h2>
          <span className="text-muted-foreground text-[13px]">
            {t(`subs.${KEYS[step - 1]}${step === 3 && sizes ? "Sizes" : ""}`)}
          </span>
        </div>
        <div className="px-4 pt-4 pb-5 md:px-5 md:pt-5">
          <Swap id={step} className="flex flex-col gap-[18px]">
            {step === 1 && (
              <CategoryStep
                value={draft.category}
                onPick={(slug) =>
                  slug !== draft.category &&
                  update({ category: slug, specs: {}, picks: {}, offers: {} })
                }
              />
            )}
            {step === 2 && (
              <DetailsStep
                form={form}
                draft={draft}
                tried={tried}
                update={update}
              />
            )}
            {step === 3 && (
              <VariantsStep form={form} draft={draft} update={update} />
            )}
            {step === 4 && (
              <PhotosStep
                form={form}
                draft={draft}
                tried={tried}
                setDraft={setDraft}
                update={update}
              />
            )}
            {step === 5 && (
              <DescriptionStep
                draft={draft}
                tried={tried}
                setDraft={setDraft}
              />
            )}
            {step === 6 && (
              <OffersStep
                form={form}
                draft={draft}
                tried={tried}
                update={update}
              />
            )}
            {step === 7 && (
              <ReviewStep
                form={form}
                draft={draft}
                duplicates={duplicates}
                update={update}
              />
            )}
            <FieldError
              id="wizard-error"
              message={tried && problem ? t(`errors.${problem}`) : undefined}
            />
          </Swap>
        </div>
        <div className="border-muted flex justify-between gap-2.5 border-t px-5 py-4 max-md:hidden">
          {back}
          {forward}
        </div>
      </section>

      <div
        data-action-bar
        className="bg-background border-border fixed inset-x-0 bottom-0 z-30 flex gap-2.5 border-t px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] md:hidden [&>*]:flex-1"
      >
        {back}
        {forward}
      </div>
    </PanelPage>
  );
}
