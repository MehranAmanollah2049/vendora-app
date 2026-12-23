"use client";

import { useLocale } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { FieldError } from "~/components/field-error";
import { Swap } from "~/components/swap";
import { SELLER_NAV } from "~/config/nav";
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
} from "~/modules/seller/queries";
import type { ProductHead } from "~/modules/seller/types";
import { Button, buttonVariants } from "~/ui/button";
import { TOAST_MS } from "~/ui/sonner";
import { PanelPage } from "~/widgets/account-shell/panel-page";

import {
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
export function NewProductView() {
  const t = useT("seller.new");
  const errorText = useErrorText();
  const router = useRouter();
  const locale = useLocale() as Locale;
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [step, setStep] = useState(1);
  const [tried, setTried] = useState(false);
  const [duplicates, setDuplicates] = useState<ProductHead[]>();
  const { data: form, isPending: formPending } = useCategoryForm(
    draft.category,
  );
  const check = useCheckProduct();
  const create = useCreateProduct();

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
    create.isPending;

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

  const goTo = (next: number) => {
    setStep(next);
    setTried(false);
    if (next === STEPS && form) {
      setDuplicates(undefined);
      check.mutate(toBody(form, draft), {
        onSuccess: setDuplicates,
        onError: (error) => {
          setStep(STEPS - 1);
          onServerError(error);
        },
      });
    }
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
    create.mutate(toBody(form!, draft), {
      onSuccess: () => {
        toast.success(t("sent"));
        router.push(SELLER_NAV.sell.href);
      },
      onError: onServerError,
    });
  };

  const back =
    step === 1 ? (
      <Link
        href={SELLER_NAV.sell.href}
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
      {step === STEPS ? t("send") : t("continue")}
    </Button>
  );

  return (
    <PanelPage
      title={t("title")}
      back={SELLER_NAV.sell.href}
      heading={
        <div className="max-md:hidden">
          <h1 className="text-[26px] font-bold">{t("title")}</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            {t("stepOf", { n: step, total: STEPS })}
          </p>
        </div>
      }
    >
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
