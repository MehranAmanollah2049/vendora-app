"use client";

import {
  Delete02Icon,
  MoreHorizontalIcon,
  PencilEdit02Icon,
} from "@hugeicons/core-free-icons";
import { useState } from "react";
import { toast } from "sonner";

import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { useHydrated } from "~/hooks/use-hydrated";
import { PHONE_QUERY, useMediaQuery } from "~/hooks/use-media-query";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { useErrorText } from "~/modules/auth/use-error-text";
import { useDeletePost } from "~/modules/questions/queries";
import { useDeleteReview } from "~/modules/reviews/queries";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Popover, PopoverContent, PopoverTrigger } from "~/ui/popover";
import { Ripple } from "~/ui/ripple";
import { TOAST_MS } from "~/ui/sonner";

import { QuestionDialog } from "./question-dialog";

const ROW =
  "hover:bg-muted focus-visible:ring-ring relative flex h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-start text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset md:h-9 md:text-[13px]";

type Kind = "review" | "question" | "answer";

/** The menu's words for each kind of post. */
function useCopy(kind: Kind) {
  const t = useT();
  return kind === "review"
    ? {
        own: t("reviews.own"),
        edit: t("reviews.editRow"),
        delete: t("reviews.delete"),
        deleteTitle: t("reviews.deleteTitle"),
        deleteText: t("reviews.deleteText"),
        deleted: t("reviews.deleted"),
        keep: t("reviews.keep"),
      }
    : {
        own: t(`questions.${kind}Own`),
        edit: t(`questions.${kind}Edit`),
        delete: t(`questions.${kind}Delete`),
        deleteTitle: t(`questions.${kind}DeleteTitle`),
        deleteText: t(`questions.${kind}DeleteText`),
        deleted: t(`questions.${kind}Deleted`),
        keep: t("questions.keep"),
      };
}

/** The ⋯ of the person's own review, question or answer: a popover on
 * desktop, a sheet on phones, with Edit first and Delete last (PRD §14.6);
 * "Delete" asks first. A question or an answer opens its own edit dialog on
 * `body` (as written); a review calls `onEdit`. */
export function PostMenu({
  productId,
  kind,
  id,
  body,
  onEdit,
}: {
  productId: string;
  kind: Kind;
  id: string;
  body?: string;
  onEdit?: () => void;
}) {
  const t = useT("questions");
  const copy = useCopy(kind);
  const errorText = useErrorText();
  const hydrated = useHydrated();
  const phone = useMediaQuery(PHONE_QUERY) === true;
  const removePost = useDeletePost(productId);
  const removeReview = useDeleteReview(productId);
  const remove = kind === "review" ? removeReview : removePost;
  const [popover, setPopover] = useState(false);
  const [step, setStep] = useState<"menu" | "confirm" | null>(null);
  // The last step stays on screen while the sheet closes.
  const [shownStep, setShownStep] = useState(step);
  if (step && step !== shownStep) setShownStep(step);
  const [editing, setEditing] = useState(false);

  const trigger = {
    variant: "icon",
    "aria-label": t("menu"),
    disabled: !hydrated,
    className: "-my-1 shrink-0",
  } as const;
  const edit =
    kind === "review" ? onEdit : body !== undefined && (() => setEditing(true));
  const rows = (
    <>
      {edit && (
        <button
          type="button"
          onClick={() => {
            setPopover(false);
            setStep(null);
            edit();
          }}
          className={ROW}
        >
          <Ripple />
          <Icon icon={PencilEdit02Icon} size={18} />
          {copy.edit}
        </button>
      )}
      <button
        type="button"
        onClick={() => {
          setPopover(false);
          setStep("confirm");
        }}
        className={cn(ROW, "text-link")}
      >
        <Ripple />
        <Icon icon={Delete02Icon} size={18} />
        {copy.delete}
      </button>
    </>
  );
  const dots = <Icon icon={MoreHorizontalIcon} size={18} />;
  return (
    <>
      {phone ? (
        <Button {...trigger} onClick={() => setStep("menu")}>
          {dots}
        </Button>
      ) : (
        <Popover open={popover} onOpenChange={setPopover}>
          <PopoverTrigger render={<Button {...trigger} />}>
            {dots}
          </PopoverTrigger>
          <PopoverContent
            align="end"
            aria-label={t("menu")}
            className="w-48 gap-0"
          >
            {rows}
          </PopoverContent>
        </Popover>
      )}
      <ResponsiveDialog
        open={step !== null}
        onOpenChange={(open) => {
          if (!open && !remove.isPending) setStep(null);
        }}
      >
        <ResponsiveDialogContent>
          {(step ?? shownStep) === "menu" ? (
            <>
              <ResponsiveDialogHeader title={copy.own} />
              <ResponsiveDialogBody className="gap-0 px-3 pb-5">
                {rows}
              </ResponsiveDialogBody>
            </>
          ) : (
            <>
              <ResponsiveDialogHeader title={copy.deleteTitle} />
              <ResponsiveDialogBody className="py-5">
                <p className="text-muted-foreground text-sm leading-normal">
                  {copy.deleteText}
                </p>
              </ResponsiveDialogBody>
              <ResponsiveDialogFooter confirm>
                <Button
                  size="lg"
                  loading={remove.isPending}
                  onClick={() => {
                    if (remove.isPending) return;
                    const done = {
                      onSuccess: () => {
                        toast.success(copy.deleted, {
                          duration: TOAST_MS.action,
                        });
                        setStep(null);
                      },
                      onError: (error: Error) =>
                        toast.error(errorText(error), {
                          duration: TOAST_MS.error,
                        }),
                    };
                    if (kind === "review") removeReview.mutate(undefined, done);
                    else removePost.mutate({ kind, id }, done);
                  }}
                  variant="destructive"
                >
                  {copy.delete}
                </Button>
                <Button
                  variant="ghost"
                  disabled={remove.isPending}
                  onClick={() => setStep(null)}
                  className="font-semibold"
                >
                  {copy.keep}
                </Button>
              </ResponsiveDialogFooter>
            </>
          )}
        </ResponsiveDialogContent>
      </ResponsiveDialog>
      {kind !== "review" && body !== undefined && (
        <QuestionDialog
          productId={productId}
          question={null}
          editing={{ kind, id, body }}
          open={editing}
          onOpenChange={setEditing}
        />
      )}
    </>
  );
}
