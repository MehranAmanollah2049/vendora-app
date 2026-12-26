"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { useT } from "~/i18n/use-t";
import { useErrorText } from "~/modules/auth/use-error-text";
import { ReviewFields } from "~/modules/reviews/components/review-fields";
import { ReviewedItem } from "~/modules/reviews/components/reviewed-item";
import { useSaveReview } from "~/modules/reviews/queries";
import {
  EMPTY_REVIEW,
  reviewSchema,
  type ReviewValues,
} from "~/modules/reviews/schemas";
import type { OwnReviews, Reviewable } from "~/modules/reviews/types";
import { Button } from "~/ui/button";
import { TOAST_MS } from "~/ui/sonner";

type Props = {
  productId: string;
  item: Pick<Reviewable, "title" | "image" | "variantLabel">;
  /** The person's review, to change it. */
  own: OwnReviews["review"];
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/** Write or edit your review of a product (PRD §14.7, boards
 * `ProductReview`, `ProductReviewEdit`); the ⋯ menu deletes it. */
export function ReviewDialog({ open, onOpenChange, ...props }: Props) {
  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialogContent>
        <Steps {...props} onDone={() => onOpenChange(false)} />
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

/** Gone when the dialog closes, and what was written with it. */
function Steps({
  productId,
  item,
  own: current,
  onDone,
}: Omit<Props, "open" | "onOpenChange"> & { onDone: () => void }) {
  const t = useT("reviews");
  const errorText = useErrorText();
  // As it opened: it stays the same form while it is sent.
  const [own] = useState(current);
  const save = useSaveReview();
  // Here, so "Keep my review" goes back to what was written.
  const form = useForm<ReviewValues>({
    resolver: zodResolver(reviewSchema),
    // The text as the person wrote it, not as translated for the page.
    defaultValues: own
      ? {
          rating: own.rating,
          recommend: own.recommend ?? undefined,
          title: (own.original ?? own).title,
          pros: (own.original ?? own).pros,
          cons: (own.original ?? own).cons,
          body: (own.original ?? own).body,
        }
      : EMPTY_REVIEW,
    mode: "onChange",
  });
  const { isValid, isDirty } = form.formState;
  const done = (text: string) => ({
    onSuccess: ({ status }: { status: string }) => {
      toast.success(status === "approved" ? t("live") : text, {
        duration: TOAST_MS.action,
      });
      onDone();
    },
    onError: (error: Error) =>
      toast.error(errorText(error), { duration: TOAST_MS.error }),
  });

  const submit = form.handleSubmit((review) => {
    if (save.isPending) return;
    save.mutate({ ...review, productId }, done(t(own ? "updated" : "posted")));
  });
  return (
    <>
      <ResponsiveDialogHeader title={t(own ? "edit" : "write")} />
      <form
        noValidate
        onSubmit={(event) => void submit(event)}
        className="flex min-h-0 flex-1 flex-col"
      >
        <ResponsiveDialogBody className="gap-5 py-5">
          <div className="border-border flex shrink-0 items-center gap-3 rounded-xl border p-2.5">
            <ReviewedItem item={item} />
          </div>
          <ReviewFields form={form} />
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter note={t("rules")}>
          <Button
            type="submit"
            size="lg"
            disabled={!isValid || (own !== null && !isDirty)}
            loading={save.isPending}
          >
            {t(own ? "save" : "post")}
          </Button>
        </ResponsiveDialogFooter>
      </form>
    </>
  );
}
