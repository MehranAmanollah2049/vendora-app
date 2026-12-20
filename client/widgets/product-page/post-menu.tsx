"use client";

import { Delete02Icon, MoreHorizontalIcon } from "@hugeicons/core-free-icons";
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
import { useErrorText } from "~/modules/auth/use-error-text";
import { useDeletePost } from "~/modules/questions/queries";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Popover, PopoverContent, PopoverTrigger } from "~/ui/popover";
import { Ripple } from "~/ui/ripple";
import { TOAST_MS } from "~/ui/sonner";

const ROW =
  "hover:bg-muted focus-visible:ring-ring text-link relative flex h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-start text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset md:h-9 md:text-[13px]";

/** The ⋯ of the person's own question or answer: a popover on desktop, a
 * sheet on phones; "Delete" asks first. */
export function PostMenu({
  productId,
  kind,
  id,
}: {
  productId: string;
  kind: "question" | "answer";
  id: string;
}) {
  const t = useT("questions");
  const errorText = useErrorText();
  const hydrated = useHydrated();
  const phone = useMediaQuery(PHONE_QUERY) === true;
  const remove = useDeletePost(productId);
  const [popover, setPopover] = useState(false);
  const [step, setStep] = useState<"menu" | "confirm" | null>(null);

  const trigger = {
    variant: "icon",
    "aria-label": t("menu"),
    disabled: !hydrated,
    className: "-my-1 shrink-0",
  } as const;
  const deleteRow = (
    <button
      type="button"
      onClick={() => {
        setPopover(false);
        setStep("confirm");
      }}
      className={ROW}
    >
      <Ripple />
      <Icon icon={Delete02Icon} size={18} />
      {t(`${kind}Delete`)}
    </button>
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
          <PopoverContent align="end" aria-label={t("menu")} className="w-48">
            {deleteRow}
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
          {step === "menu" ? (
            <>
              <ResponsiveDialogHeader title={t(`${kind}Own`)} />
              <ResponsiveDialogBody className="px-3 pb-5">
                {deleteRow}
              </ResponsiveDialogBody>
            </>
          ) : (
            <>
              <ResponsiveDialogHeader title={t(`${kind}DeleteTitle`)} />
              <ResponsiveDialogBody className="py-5">
                <p className="text-muted-foreground text-sm leading-normal">
                  {t(`${kind}DeleteText`)}
                </p>
              </ResponsiveDialogBody>
              <ResponsiveDialogFooter confirm>
                <Button
                  size="lg"
                  loading={remove.isPending}
                  onClick={() => {
                    if (remove.isPending) return;
                    remove.mutate(
                      { kind, id },
                      {
                        onSuccess: () => {
                          toast.success(t(`${kind}Deleted`), {
                            duration: TOAST_MS.action,
                          });
                          setStep(null);
                        },
                        onError: (error) =>
                          toast.error(errorText(error), {
                            duration: TOAST_MS.error,
                          }),
                      },
                    );
                  }}
                  className="bg-brand hover:bg-link"
                >
                  {t(`${kind}Delete`)}
                </Button>
                <Button
                  variant="ghost"
                  disabled={remove.isPending}
                  onClick={() => setStep(null)}
                  className="font-semibold"
                >
                  {t("keep")}
                </Button>
              </ResponsiveDialogFooter>
            </>
          )}
        </ResponsiveDialogContent>
      </ResponsiveDialog>
    </>
  );
}
