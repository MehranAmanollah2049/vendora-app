"use client";

import { PackageIcon } from "@hugeicons/core-free-icons";
import { useState } from "react";

import { EmptyState } from "~/components/empty-state";
import { FieldError } from "~/components/field-error";
import { Swap } from "~/components/swap";
import { ADMIN_NAV } from "~/config/nav";
import { useRouter } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { ApiError } from "~/lib/api-client";
import { cn } from "~/lib/utils";
import { useAdminProduct, useProductAction } from "~/modules/admin/queries";
import type { AdminProduct } from "~/modules/admin/types";
import { useCategoryForm } from "~/modules/seller/queries";
import type { CategoryForm } from "~/modules/seller/types";
import { Button } from "~/ui/button";
import { Skeleton } from "~/ui/skeleton";
import {
  EMPTY_DRAFT,
  stepProblem,
  toBody,
  type Draft,
} from "~/views/seller/new-product-draft";
import {
  DescriptionStep,
  DetailsStep,
  PhotosStep,
} from "~/views/seller/new-product-steps";
import { PANEL } from "~/views/seller/sell-search-view";
import { PanelPage } from "~/widgets/account-shell/panel-page";

import { useConfirm } from "./product-parts";

/** The wizard's steps an edit covers: details, photos, description. */
const SECTIONS = [
  [2, "details"],
  [4, "photos"],
  [5, "description"],
] as const;

const draftOf = (p: AdminProduct): Draft => ({
  ...EMPTY_DRAFT,
  category: p.editable.category,
  brand: p.editable.brand,
  title: p.editable.title,
  description: p.editable.description,
  specs: Object.fromEntries(
    Object.entries(p.editable.specs).map(([k, v]) => [
      k,
      typeof v === "number" ? String(v) : v,
    ]),
  ),
  photos: p.editable.images,
  colorPhotos: p.editable.colorImages,
});

/** Each color the variants use, by value, for its photo. */
const colorsOfProduct = (p: AdminProduct) =>
  p.colors.map((c) => ({ pick: c.value, name: c.label, hex: c.hex }));

/** The colors whose photo changed. */
const changedPhotos = (draft: Draft, before: Record<string, string>) =>
  Object.fromEntries(
    Object.entries(draft.colorPhotos).filter(([c, url]) => before[c] !== url),
  );

/**
 * Edit a product (PRD §4.1, §12.8 "create/edit (same wizard)"): the
 * wizard's details, photos and description on one page; the category and
 * variants stay, since they hold the offers. A product in review is
 * approved as it is saved ("Edit first").
 */
export function AdminProductEditView({ id }: { id: string }) {
  const t = useT("admin.products");
  const product = useAdminProduct(id);
  const form = useCategoryForm(product.data?.editable.category ?? null, true);
  const state =
    product.isError || form.isError || product.data?.status === "merged"
      ? "gone"
      : product.data && form.data
        ? "ready"
        : "loading";
  return (
    <Swap id={state}>
      {state === "ready" ? (
        <EditForm product={product.data!} form={form.data!} />
      ) : (
        <PanelPage title={t("editTitle")} back={ADMIN_NAV.products.href}>
          {state === "gone" ? (
            <EmptyState icon={PackageIcon} title={t("loadFailedOne")} />
          ) : (
            <div aria-hidden className="flex flex-col gap-4 p-4 md:mt-5 md:p-0">
              <Skeleton className="h-80 rounded-2xl" />
              <Skeleton className="h-48 rounded-2xl" />
            </div>
          )}
        </PanelPage>
      )}
    </Swap>
  );
}

function EditForm({
  product,
  form,
}: {
  product: AdminProduct;
  form: CategoryForm;
}) {
  const t = useT("admin.products");
  const tn = useT("seller.new");
  const router = useRouter();
  const action = useProductAction(product.id);
  const [draft, setDraft] = useState(() => draftOf(product));
  const [tried, setTried] = useState(false);
  const pending = product.status === "pending";
  const update = (patch: Partial<Draft>) =>
    setDraft((d) => ({ ...d, ...patch }));
  const problems = SECTIONS.map(([step]) => stepProblem(step, draft, form, 0));
  const back = `${ADMIN_NAV.products.href}/${product.id}`;

  const [confirmDialog, confirm] = useConfirm();
  const before = product.editable;
  const save = () => {
    if (problems.some(Boolean)) return setTried(true);
    const { brand, title, description, images, specs } = toBody(form, draft);
    confirm({
      title: t("confirm.saveTitle"),
      text: t(pending ? "confirm.saveApproveText" : "confirm.saveText"),
      ok: t(pending ? "saveApprove" : "save"),
      run: async () => {
        try {
          await action.mutateAsync({
            kind: "edit",
            body: {
              brand,
              title,
              description,
              images,
              specs,
              colorImages: changedPhotos(draft, before.colorImages),
            },
          });
        } catch (error) {
          if (
            error instanceof ApiError &&
            Object.keys(error.fieldErrors).length
          ) {
            setTried(true);
          }
          throw error;
        }
        if (pending) await action.mutateAsync({ kind: "approve" });
      },
      done: t(pending ? "savedApproved" : "saved"),
      // The fields as they were, and back in review if it was.
      undo: async () => {
        await action.mutateAsync({
          kind: "edit",
          body: {
            brand: before.brand ?? brand,
            title: before.title as typeof title,
            description: before.description as typeof description,
            images: before.images,
            specs: before.specs,
            colorImages: before.colorImages,
          },
        });
        if (pending) await action.mutateAsync({ kind: "reopen" });
      },
      then: () => router.push(back),
    });
  };
  const button = (
    <Button size="lg" onClick={save}>
      {t(pending ? "saveApprove" : "save")}
    </Button>
  );

  return (
    <PanelPage
      title={t("editTitle")}
      back={back}
      heading={
        <div className="flex items-start justify-between gap-4 max-md:hidden">
          <div>
            <h1 className="text-[26px] font-bold">{t("editTitle")}</h1>
            <p className="text-muted-foreground mt-1 text-sm">
              {t("editIntro", { name: product.title })}
            </p>
          </div>
          {button}
        </div>
      }
    >
      <div className="flex flex-col max-md:pb-[calc(84px+env(safe-area-inset-bottom))] md:mt-5 md:gap-5">
        {SECTIONS.map(([step, key], i) => (
          <section
            key={key}
            aria-labelledby={`edit-${key}`}
            className={cn(PANEL, i === 0 && "max-md:border-t-0")}
          >
            <div className="md:border-border flex flex-col gap-[3px] px-4 pt-4 pb-1 md:border-b md:px-5 md:py-4">
              <h2 id={`edit-${key}`} className="text-[17px] font-bold">
                {tn(`titles.${key}`)}
              </h2>
            </div>
            <div className="flex flex-col gap-[18px] px-4 pt-4 pb-5 md:px-5 md:pt-5">
              {step === 2 && (
                <DetailsStep
                  form={form}
                  draft={draft}
                  tried={tried}
                  update={update}
                />
              )}
              {step === 4 && (
                <PhotosStep
                  form={form}
                  colors={colorsOfProduct(product)}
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
              <FieldError
                id={`edit-${key}-error`}
                message={
                  tried && problems[i] ? tn(`errors.${problems[i]}`) : undefined
                }
              />
            </div>
          </section>
        ))}
      </div>
      {confirmDialog}
      <div
        data-action-bar
        className="bg-background border-border fixed inset-x-0 bottom-0 z-30 flex border-t px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] md:hidden [&>*]:flex-1"
      >
        {button}
      </div>
    </PanelPage>
  );
}
