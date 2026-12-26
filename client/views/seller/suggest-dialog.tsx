"use client";

import { useState } from "react";
import { toast } from "sonner";

import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { ResponsiveSelect } from "~/components/responsive-select";
import { useT } from "~/i18n/use-t";
import { useErrorText } from "~/modules/auth/use-error-text";
import { useSuggestEdit } from "~/modules/seller/queries";
import {
  SUGGESTION_FIELDS,
  type SellProduct,
  type SuggestionField,
} from "~/modules/seller/types";
import { Button } from "~/ui/button";
import { TOAST_MS } from "~/ui/sonner";
import { Textarea } from "~/ui/textarea";

import { Field } from "./sell-product-view";

/** The fewest characters, as the server asks (PRD §4.1.2). */
const MIN: Record<SuggestionField, number> = {
  title: 3,
  description: 20,
  images: 10,
  specs: 10,
};
const MAX: Record<SuggestionField, number> = {
  title: 120,
  description: 2000,
  images: 1000,
  specs: 1000,
};

/** A new title or description starts from the current English text; the
 * rest is a note. */
const startOf = (product: SellProduct, field: SuggestionField) =>
  field === "title" || field === "description" ? product.english[field] : "";

/**
 * "Suggest an edit" (board `SellerProduct`, PRD §4.1.2): what should change
 * and the change. An admin checks it (10C); it shows under My products →
 * Edit suggestions.
 */
export function SuggestDialog({
  product,
  open,
  onClose,
}: {
  product: SellProduct;
  open: boolean;
  onClose: () => void;
}) {
  const t = useT("seller.suggest");
  return (
    <ResponsiveDialog open={open} onOpenChange={(o) => !o && onClose()}>
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader
          title={t("title")}
          description={product.title}
        />
        {/* A fresh form each time it opens. */}
        {open && <SuggestForm product={product} onSent={onClose} />}
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

function SuggestForm({
  product,
  onSent,
}: {
  product: SellProduct;
  onSent: () => void;
}) {
  const t = useT("seller.suggest");
  const errorText = useErrorText();
  const suggest = useSuggestEdit(product.id);
  const [field, setField] = useState<SuggestionField>("description");
  const [text, setText] = useState(() => startOf(product, "description"));
  const [tried, setTried] = useState(false);
  const clean = text.trim();
  const problem =
    clean.length < MIN[field]
      ? t("tooShort", { count: MIN[field] })
      : clean === startOf(product, field).trim()
        ? t("unchanged")
        : null;

  const send = () => {
    if (suggest.isPending) return;
    if (problem) {
      setTried(true);
      return;
    }
    suggest.mutate(
      { field, text: clean },
      {
        onSuccess: ({ status }) => {
          toast.success(t(status === "approved" ? "approved" : "sent"));
          onSent();
        },
        onError: (e) => toast.error(errorText(e), { duration: TOAST_MS.error }),
      },
    );
  };

  return (
    <>
      <ResponsiveDialogBody>
        <div className="flex flex-col gap-4">
          <Field id="suggest-field" label={t("what")}>
            <ResponsiveSelect
              label={t("what")}
              value={field}
              onValueChange={(value) => {
                const next = value as SuggestionField;
                setField(next);
                setText(startOf(product, next));
                setTried(false);
              }}
              options={SUGGESTION_FIELDS.map((value) => ({
                value,
                label: t(`fields.${value}`),
              }))}
            />
          </Field>
          <Field
            id="suggest-text"
            label={t("change")}
            error={tried && problem ? problem : undefined}
          >
            <Textarea
              id="suggest-text"
              lang="en"
              dir="ltr"
              value={text}
              maxLength={MAX[field]}
              placeholder={t(
                field === "title" || field === "description"
                  ? `placeholders.${field}`
                  : "placeholders.note",
              )}
              aria-invalid={tried && !!problem}
              aria-describedby={
                tried && problem ? "suggest-text-error" : undefined
              }
              onChange={(e) => setText(e.target.value)}
            />
          </Field>
        </div>
      </ResponsiveDialogBody>
      <ResponsiveDialogFooter>
        <Button size="lg" loading={suggest.isPending} onClick={send}>
          {t("send")}
        </Button>
      </ResponsiveDialogFooter>
    </>
  );
}
