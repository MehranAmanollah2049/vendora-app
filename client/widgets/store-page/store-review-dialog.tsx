"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircleIcon, PackageIcon } from "@hugeicons/core-free-icons";
import Image from "next/image";
import { useLocale } from "next-intl";
import { useId, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { EmptyState } from "~/components/empty-state";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { Swap } from "~/components/swap";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { ApiError } from "~/lib/api-client";
import { formatDayMonth } from "~/lib/dates";
import { cn } from "~/lib/utils";
import { useErrorText } from "~/modules/auth/use-error-text";
import { ReviewFields } from "~/modules/reviews/components/review-fields";
import { usePostReview, useReviewable } from "~/modules/reviews/queries";
import {
  EMPTY_REVIEW,
  reviewSchema,
  type ReviewValues,
} from "~/modules/reviews/schemas";
import type { Reviewable } from "~/modules/reviews/types";
import type { StoreDetail } from "~/modules/stores/types";
import { Button } from "~/ui/button";
import { Skeleton } from "~/ui/skeleton";
import { TOAST_MS } from "~/ui/sonner";

import { useStoreTab } from "./use-store-tab";

type Props = {
  store: StoreDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/** "Write a review" on a store's page (PRD §14.7, boards `StoreReview`,
 * `StoreReviewNone` and their phone versions): a product the person received
 * from it, then its review. Stores have no reviews of their own. */
export function StoreReviewDialog({ store, open, onOpenChange }: Props) {
  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader title={useT("reviews")("write")} />
        <Steps store={store} onDone={() => onOpenChange(false)} />
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

/** Gone when the dialog closes, and what was written with it. */
function Steps({ store, onDone }: { store: StoreDetail; onDone: () => void }) {
  const t = useT();
  const errorText = useErrorText();
  const [, setTab] = useStoreTab();
  const {
    data: items,
    isError,
    isFetching,
    refetch,
  } = useReviewable(store.slug);
  const [picked, setPicked] = useState<string | null>(null);
  const [step, setStep] = useState<"pick" | "write">("pick");
  const post = usePostReview();
  // Here, so "Change" keeps what was written.
  const form = useForm<ReviewValues>({
    resolver: zodResolver(reviewSchema),
    defaultValues: EMPTY_REVIEW,
    mode: "onChange",
  });
  const { isValid } = form.formState;
  const item = items?.find((i) => i.productId === picked);

  if (step === "write" && item) {
    const submit = form.handleSubmit((review) => {
      if (post.isPending) return;
      post.mutate(
        { ...review, productId: item.productId, store: store.slug },
        {
          onSuccess: () => {
            toast.success(t("reviews.posted"), { duration: TOAST_MS.action });
            onDone();
          },
          onError: (error) =>
            toast.error(
              error instanceof ApiError && error.status === 409
                ? t("reviews.already")
                : errorText(error),
              { duration: TOAST_MS.error },
            ),
        },
      );
    });
    return (
      <form
        noValidate
        onSubmit={(event) => void submit(event)}
        className="flex min-h-0 flex-1 flex-col"
      >
        <ResponsiveDialogBody className="gap-5 py-5">
          <div className="border-border flex shrink-0 items-center gap-3 rounded-xl border p-2.5">
            <ItemText item={item} />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setStep("pick")}
              className="text-link hover:text-link-hover px-2 font-semibold"
            >
              {t("reviews.change")}
            </Button>
          </div>
          <ReviewFields form={form} />
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter note={t("reviews.rules")}>
          <Button
            type="submit"
            size="lg"
            disabled={!isValid}
            loading={post.isPending}
          >
            {t("reviews.post")}
          </Button>
        </ResponsiveDialogFooter>
      </form>
    );
  }

  const none = items?.length === 0;
  return (
    <>
      <ResponsiveDialogBody className="py-5">
        <Swap
          id={items ? (none ? "none" : "ready") : isError ? "error" : "loading"}
          className="flex flex-col gap-4"
        >
          {none ? (
            <EmptyState
              size="sm"
              icon={PackageIcon}
              title={t("reviews.noneTitle")}
              description={t("reviews.noneText", { name: store.name })}
            />
          ) : isError && !items ? (
            <EmptyState
              size="sm"
              icon={AlertCircleIcon}
              title={t("list.loadFailed")}
              action={
                <Button
                  variant="secondary"
                  loading={isFetching}
                  onClick={() => void refetch()}
                >
                  {t("auth.code.retry")}
                </Button>
              }
            />
          ) : (
            <>
              <p className="text-muted-foreground text-sm">
                {t("reviews.pick", { name: store.name })}
              </p>
              {items ? (
                <ItemPicker items={items} picked={picked} onPick={setPicked} />
              ) : (
                <div className="flex flex-col gap-2">
                  {Array.from({ length: 3 }, (_, i) => (
                    <Skeleton key={i} className="h-16.5 rounded-xl" />
                  ))}
                </div>
              )}
            </>
          )}
        </Swap>
      </ResponsiveDialogBody>
      <ResponsiveDialogFooter>
        {none ? (
          <Button
            size="lg"
            onClick={() => {
              void setTab("products");
              onDone();
            }}
          >
            {t("reviews.browse", { name: store.name })}
          </Button>
        ) : (
          <Button
            size="lg"
            disabled={!item || item.reviewed}
            onClick={() => setStep("write")}
          >
            {t("reviews.continue")}
          </Button>
        )}
      </ResponsiveDialogFooter>
    </>
  );
}

function ItemPicker({
  items,
  picked,
  onPick,
}: {
  items: Reviewable[];
  picked: string | null;
  onPick: (productId: string) => void;
}) {
  const t = useT("reviews");
  const locale = useLocale() as Locale;
  const name = useId();
  return (
    <div
      role="radiogroup"
      aria-label={t("pickLabel")}
      className="flex flex-col gap-2"
    >
      {items.map((item) => {
        const { productId, reviewed } = item;
        const on = productId === picked && !reviewed;
        return (
          <label
            key={productId}
            className={cn(
              "border-border has-focus-visible:ring-ring relative flex items-center gap-3 rounded-xl border p-2.5 pe-3 transition-[border-color,box-shadow] duration-200 has-focus-visible:ring-2",
              reviewed
                ? "cursor-default"
                : "hover:border-badge-border cursor-pointer",
              on &&
                "border-brand hover:border-brand shadow-[inset_0_0_0_1px_var(--color-brand)]",
            )}
          >
            <input
              type="radio"
              name={name}
              checked={on}
              disabled={reviewed}
              onChange={() => onPick(productId)}
              className="absolute size-px opacity-0"
            />
            <ItemText item={item} off={reviewed} />
            <span className="text-faint shrink-0 text-xs">
              {reviewed
                ? t("reviewed")
                : t("delivered", {
                    date: formatDayMonth(item.deliveredAt, locale),
                  })}
            </span>
            <span
              aria-hidden
              className={cn(
                "grid size-5 shrink-0 place-items-center rounded-full border-[1.5px] transition-colors duration-200",
                on ? "border-brand" : "border-badge-border",
              )}
            >
              <span
                className={cn(
                  "bg-brand size-2.5 rounded-full transition-[scale] duration-300 ease-[cubic-bezier(.34,1.56,.64,1)] motion-reduce:transition-none",
                  !on && "scale-0",
                )}
              />
            </span>
          </label>
        );
      })}
    </div>
  );
}

const ItemText = ({
  item,
  off = false,
}: {
  item: Reviewable;
  off?: boolean;
}) => (
  <>
    <span
      className={cn(
        "bg-muted grid size-11 shrink-0 place-items-center rounded-lg",
        off && "opacity-50",
      )}
    >
      <Image
        src={item.image}
        alt=""
        width={44}
        height={44}
        className="size-11 object-contain p-1"
      />
    </span>
    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span
        className={cn("truncate text-sm font-semibold", off && "text-faint")}
      >
        {item.title}
      </span>
      {item.variantLabel && (
        <span
          className={cn(
            "truncate text-xs",
            off ? "text-faint" : "text-muted-foreground",
          )}
        >
          <bdi>{item.variantLabel}</bdi>
        </span>
      )}
    </span>
  </>
);
