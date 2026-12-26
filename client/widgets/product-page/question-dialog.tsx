"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useId } from "react";
import { useForm, useWatch } from "react-hook-form";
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
import { useEditPost, usePost } from "~/modules/questions/queries";
import {
  LIMITS,
  postSchema,
  type PostValues,
} from "~/modules/questions/schemas";
import { ReviewedItem } from "~/modules/reviews/components/reviewed-item";
import type { Reviewable } from "~/modules/reviews/types";
import { Button } from "~/ui/button";
import { TOAST_MS } from "~/ui/sonner";
import { Textarea } from "~/ui/textarea";

type Props = {
  productId: string;
  /** What a new question is about. */
  item?: Pick<Reviewable, "title" | "image" | "variantLabel">;
  /** The one to answer; none: a new question. */
  question: { id: string; body: string } | null;
  /** The person's own question or answer to change, as written. */
  editing?: { kind: "question" | "answer"; id: string; body: string };
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/** Ask about a product, answer a question, or change your own (PRD §14.7,
 * boards `ProductQuestion` + `Mobile…`). */
export function QuestionDialog({ open, onOpenChange, ...props }: Props) {
  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialogContent>
        <Form {...props} onDone={() => onOpenChange(false)} />
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

/** Gone when the dialog closes, and what was written with it. */
function Form({
  productId,
  item,
  question,
  editing,
  onDone,
}: Omit<Props, "open" | "onOpenChange"> & { onDone: () => void }) {
  const t = useT();
  const id = useId();
  const errorText = useErrorText();
  const post = usePost(productId);
  const edit = useEditPost(productId);
  const kind = editing?.kind ?? (question ? "answer" : "question");
  const max = LIMITS[kind];
  const form = useForm<PostValues>({
    resolver: zodResolver(postSchema(kind)),
    defaultValues: { body: editing?.body ?? "" },
    mode: "onChange",
  });
  const body = useWatch({ control: form.control, name: "body" });
  const pending = post.isPending || edit.isPending;

  const submit = form.handleSubmit((values) => {
    if (pending) return;
    const done = {
      onSuccess: ({ status }: { status: string }) => {
        const said =
          status === "approved" ? "Live" : editing ? "Updated" : "Posted";
        toast.success(t(`questions.${kind}${said}`), {
          duration: TOAST_MS.action,
        });
        onDone();
      },
      onError: (error: Error) =>
        toast.error(errorText(error), { duration: TOAST_MS.error }),
    };
    if (editing) edit.mutate({ ...editing, ...values }, done);
    else post.mutate({ questionId: question?.id, ...values }, done);
  });
  return (
    <>
      <ResponsiveDialogHeader
        title={t(
          editing
            ? `questions.${kind}EditTitle`
            : question
              ? "questions.answer"
              : "questions.ask",
        )}
      />
      <form
        noValidate
        onSubmit={(event) => void submit(event)}
        className="flex min-h-0 flex-1 flex-col"
      >
        <ResponsiveDialogBody className="gap-4 py-5">
          <p className="text-muted-foreground text-sm leading-normal">
            {t(`questions.${kind}Note`)}
          </p>
          {editing ? null : question ? (
            <p className="bg-muted shrink-0 rounded-xl px-3.5 py-3 text-sm leading-normal font-medium wrap-break-word">
              <bdi>{question.body}</bdi>
            </p>
          ) : (
            item && (
              <div className="border-border flex shrink-0 items-center gap-3 rounded-xl border p-2.5">
                <ReviewedItem item={item} />
              </div>
            )
          )}
          <div>
            <label
              htmlFor={`${id}-body`}
              className="mb-2.5 block text-sm font-semibold"
            >
              {t(`questions.${kind}Label`)}
              <span aria-hidden className="text-brand ms-0.5">
                *
              </span>
            </label>
            <Textarea
              id={`${id}-body`}
              placeholder={t(`questions.${kind}Hint`)}
              maxLength={max}
              aria-required
              {...form.register("body")}
            />
            <div className="text-faint flex justify-end pt-1.5 text-xs">
              <span className="tabular-nums">
                {t("reviews.count", { length: body.length, max })}
              </span>
            </div>
          </div>
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter note={t("reviews.rules")}>
          <Button
            type="submit"
            size="lg"
            disabled={
              !form.formState.isValid || (!!editing && !form.formState.isDirty)
            }
            loading={pending}
          >
            {editing ? t("reviews.save") : t(`questions.${kind}Post`)}
          </Button>
        </ResponsiveDialogFooter>
      </form>
    </>
  );
}
