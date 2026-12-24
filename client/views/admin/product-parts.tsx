"use client";

import {
  ArrowRight01Icon,
  InformationCircleIcon,
} from "@hugeicons/core-free-icons";
import { useQueryClient } from "@tanstack/react-query";
import Image from "next/image";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { FieldError } from "~/components/field-error";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { StatusBadge, type StatusTone } from "~/components/status-badge";
import { Swap } from "~/components/swap";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import {
  adminKeys,
  useAdminProduct,
  useProductAction,
  type ProductAction,
} from "~/modules/admin/queries";
import type { AdminProduct } from "~/modules/admin/types";
import { useErrorText } from "~/modules/auth/use-error-text";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Skeleton } from "~/ui/skeleton";
import { TOAST_MS } from "~/ui/sonner";
import { Textarea } from "~/ui/textarea";

const SIZE = {
  xs: "size-10 rounded-[10px]",
  sm: "size-12 rounded-xl",
  lg: "size-24 rounded-xl",
};

/** A product photo on white in a hairline square (PRD §14.8). */
export function Thumb({
  src,
  size,
  className,
}: {
  src: string | null;
  size: keyof typeof SIZE;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "border-muted bg-background relative block shrink-0 overflow-hidden border",
        SIZE[size],
        className,
      )}
    >
      {src && (
        <Image
          src={src}
          alt=""
          fill
          sizes="96px"
          draggable={false}
          className="object-contain p-1"
        />
      )}
    </span>
  );
}

const TONE: Record<AdminProduct["status"], [StatusTone, string]> = {
  pending: ["wait", "inReview"],
  approved: ["ok", "live"],
  rejected: ["danger", "rejected"],
  hidden: ["off", "hidden"],
  merged: ["off", "merged"],
};

/** Its status; a live product with a seller color waiting is in review. */
export function ProductBadge({
  status,
  newColors,
  live,
}: {
  status: AdminProduct["status"];
  newColors: number;
  /** Auto-process moves it on soon: the dot pulses. */
  live?: boolean;
}) {
  const t = useT("admin.products.status");
  const [tone, key] =
    status === "approved" && newColors ? TONE.pending : TONE[status];
  return (
    <StatusBadge tone={tone} live={live}>
      {t(status === "approved" && newColors ? "newColor" : key)}
    </StatusBadge>
  );
}

const PRESETS = ["watermark", "duplicate", "specs"] as const;
const MIN_REASON = 10;

/** "Reject this product?" (board `Admin`). */
export function RejectDialog({
  id,
  open,
  onClose,
}: {
  id: string;
  open: boolean;
  onClose: () => void;
}) {
  const t = useT("admin.products.reject");
  const action = useProductAction(id);
  return (
    <ReasonDialog
      open={open}
      onClose={onClose}
      title={t("title")}
      presets={PRESETS.map((key) => t(`presets.${key}`))}
      run={(reason) => action.mutateAsync({ kind: "reject", reason })}
      done={t("done")}
      undo={() => action.mutateAsync({ kind: "reopen" })}
    />
  );
}

/**
 * A decision that needs a reason the other side reads (board `Admin`):
 * presets to start from or free text, at least 10 characters. Rejecting a
 * product, a suggestion, a post, a request or a withdrawal; suspending a
 * store. Its toast has Undo when `undo` is given.
 */
export function ReasonDialog({
  open,
  onClose,
  title,
  text,
  presets,
  ok,
  run,
  done,
  undo,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  /** The line under the title; "Tell them why…" by default. */
  text?: string;
  presets: string[];
  /** The red button; "Reject" by default. */
  ok?: string;
  run: (reason: string) => Promise<unknown>;
  done: string;
  undo?: () => Promise<unknown>;
}) {
  const t = useT("admin.products.reject");
  const errorText = useErrorText();
  const undoOf = useUndo();
  const [why, setWhy] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const bad = why.trim().length < MIN_REASON;
  const close = () => {
    if (busy) return;
    onClose();
    setWhy("");
    setTried(false);
  };
  const confirm = () => {
    if (busy) return;
    if (bad) return setTried(true);
    setBusy(true);
    run(why.trim()).then(
      () => {
        toast.success(done, undo && undoOf(undo));
        setBusy(false);
        onClose();
        setWhy("");
        setTried(false);
      },
      (e: Error) => {
        setBusy(false);
        toast.error(errorText(e), { duration: TOAST_MS.error });
      },
    );
  };
  return (
    <ResponsiveDialog open={open} onOpenChange={(o) => !o && close()}>
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader title={title} />
        <ResponsiveDialogBody className="gap-4 py-5">
          <p className="text-muted-foreground text-sm leading-normal">
            {text ?? t("text")}
          </p>
          <div className="flex flex-wrap gap-2">
            {presets.map((preset) => (
              <Button
                key={preset}
                variant="chip"
                size="sm"
                onClick={() => setWhy(preset)}
                className="h-auto min-h-8 py-1.5 text-start whitespace-normal"
              >
                {preset}
              </Button>
            ))}
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="reject-why" className="text-sm font-semibold">
              {t("reason")}
            </label>
            <Textarea
              id="reject-why"
              value={why}
              maxLength={300}
              placeholder={t("placeholder")}
              aria-invalid={tried && bad}
              aria-describedby={tried && bad ? "reject-why-error" : undefined}
              onChange={(e) => setWhy(e.target.value)}
            />
            <FieldError
              id="reject-why-error"
              message={
                tried && bad ? t("tooShort", { count: MIN_REASON }) : undefined
              }
            />
          </div>
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter confirm>
          <Button
            size="lg"
            variant="destructive"
            loading={busy}
            onClick={confirm}
          >
            {ok ?? t("ok")}
          </Button>
          <Button
            variant="ghost"
            disabled={busy}
            onClick={close}
            className="font-semibold"
          >
            {t("cancel")}
          </Button>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

/**
 * "Merge into another product" (PRD §4.1, board `Admin`): pick the target
 * among the duplicate check's matches, see how the variants map, merge.
 * `id` null: closed.
 */
export function MergeDialog({
  id,
  into,
  onClose,
  onMerged,
}: {
  id: string | null;
  /** Picked to start with (a duplicate's Merge button). */
  into?: string;
  onClose: () => void;
  onMerged?: () => void;
}) {
  const t = useT("admin.products.merge");
  // The rows stay while it closes.
  const [shown, setShown] = useState(id);
  if (id && id !== shown) setShown(id);
  const [picked, setPicked] = useState<string | undefined>(into);
  const [opened, setOpened] = useState(id);
  if (id !== opened) {
    setOpened(id);
    setPicked(into);
  }
  const from = useAdminProduct(shown);
  const target = useAdminProduct(picked ?? null);
  const action = useProductAction(shown ?? "");
  const errorText = useErrorText();
  const candidates = from.data?.duplicates ?? [];
  const name = candidates.find((c) => c.id === picked)?.title ?? "";

  const confirm = () => {
    if (action.isPending || !picked) return;
    action.mutate(
      { kind: "merge", intoId: picked },
      {
        onSuccess: () => {
          toast.success(t("done", { name }));
          onClose();
          onMerged?.();
        },
        onError: (e) => toast.error(errorText(e), { duration: TOAST_MS.error }),
      },
    );
  };

  return (
    <ResponsiveDialog
      open={id !== null}
      onOpenChange={(o) => !o && !action.isPending && onClose()}
    >
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader
          title={t("title")}
          description={
            from.data ? t("text", { name: from.data.title }) : undefined
          }
        />
        <ResponsiveDialogBody className="gap-4 py-5">
          <Swap id={from.data ? "ready" : "loading"}>
            {!from.data ? (
              <div aria-hidden className="flex flex-col gap-2">
                <Skeleton className="h-16 rounded-xl" />
                <Skeleton className="h-16 rounded-xl" />
              </div>
            ) : candidates.length ? (
              <div
                role="radiogroup"
                aria-label={t("target")}
                className="flex flex-col gap-2"
              >
                {candidates.map((c) => (
                  <label
                    key={c.id}
                    className="group/ro border-badge-border has-checked:border-brand has-focus-visible:ring-ring hover:border-faint/50 has-checked:hover:border-brand flex min-h-16 cursor-pointer items-center gap-3 rounded-xl border px-3.5 transition-[border-color,box-shadow] duration-200 has-checked:shadow-[0_0_0_1px_var(--color-brand)] has-focus-visible:ring-2 has-focus-visible:ring-offset-2"
                  >
                    <input
                      type="radio"
                      name="merge-into"
                      className="sr-only"
                      checked={picked === c.id}
                      onChange={() => setPicked(c.id)}
                    />
                    <span
                      aria-hidden
                      className="border-faint/50 group-has-checked/ro:border-brand size-5 shrink-0 rounded-full border-2 transition-[border-color,border-width] duration-200 group-has-checked/ro:border-[6px]"
                    />
                    <Thumb src={c.image} size="xs" />
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <b className="truncate text-sm font-semibold">
                        {c.title}
                      </b>
                      <small className="text-muted-foreground truncate text-[13px]">
                        {[c.brand, t("sellers", { count: c.sellerCount })]
                          .filter(Boolean)
                          .join(" · ")}
                      </small>
                    </span>
                  </label>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground text-sm">{t("none")}</p>
            )}
          </Swap>
          {picked && (
            <VariantMap from={from.data} to={target.data} name={name} />
          )}
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter confirm>
          <Button
            size="lg"
            loading={action.isPending}
            aria-disabled={!picked}
            onClick={confirm}
          >
            {t("ok")}
          </Button>
          <Button
            variant="ghost"
            disabled={action.isPending}
            onClick={onClose}
            className="font-semibold"
          >
            {t("cancel")}
          </Button>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

const sameAttrs = (a: Record<string, string>, b: Record<string, string>) =>
  Object.keys(a).length === Object.keys(b).length &&
  Object.entries(a).every(([k, v]) => b[k] === v);

/** Each variant and where it goes: the target's equal one, or a new one. */
function VariantMap({
  from,
  to,
  name,
}: {
  from: AdminProduct | undefined;
  to: AdminProduct | undefined;
  name: string;
}) {
  const t = useT("admin.products.merge");
  return (
    <Swap id={from && to ? "ready" : "loading"} className="flex flex-col gap-2">
      {!from || !to ? (
        <Skeleton aria-hidden className="h-20 rounded-xl" />
      ) : (
        <>
          {from.variants.length > 0 && (
            <>
              <span className="text-sm font-semibold">{t("variants")}</span>
              <ul className="bg-muted flex flex-col gap-2 rounded-xl px-3 py-2.5">
                {from.variants.map((v) => {
                  const match = to.variants.find((x) =>
                    sameAttrs(x.attrs, v.attrs),
                  );
                  return (
                    <li
                      key={v.label}
                      className="flex items-center gap-2 text-[13px]"
                    >
                      {v.hex && (
                        <span
                          aria-hidden
                          className="border-border size-3 shrink-0 rounded-full border"
                          style={{ background: v.hex }}
                        />
                      )}
                      <span className="truncate">{v.label}</span>
                      <Icon
                        icon={ArrowRight01Icon}
                        size={14}
                        flip
                        className="text-faint shrink-0"
                      />
                      <span
                        className={cn(
                          "truncate",
                          !match && "text-muted-foreground",
                        )}
                      >
                        {match ? match.label : t("newOn", { label: v.label })}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          <p className="text-muted-foreground flex gap-2 text-[13px] leading-normal">
            <Icon
              icon={InformationCircleIcon}
              size={16}
              className="mt-0.5 shrink-0"
            />
            {t("note", { name })}
          </p>
        </>
      )}
    </Swap>
  );
}

/** One action behind its confirm (owner, 2026-12-24): what the dialog says,
 * the call, and the toast with Undo when the action can be taken back. */
export type Confirm = {
  title: string;
  text: string;
  ok: string;
  destructive?: boolean;
  run: () => Promise<unknown>;
  done: string;
  /** Takes it back; missing only for what can't be (merge, a removed color). */
  undo?: () => Promise<unknown>;
  /** After it succeeded (back to the product page). */
  then?: () => void;
};

/** The Undo toast's options. Undo calls the API itself: the page that
 * showed the toast may be gone. */
export function useUndo() {
  const t = useT("admin.products");
  const errorText = useErrorText();
  const queryClient = useQueryClient();
  return (undo: () => Promise<unknown>) => ({
    duration: TOAST_MS.undo,
    className: "toast-undo",
    action: {
      label: t("undo"),
      onClick: () =>
        void undo().then(
          () => queryClient.invalidateQueries({ queryKey: adminKeys.all }),
          (e: Error) => toast.error(errorText(e), { duration: TOAST_MS.error }),
        ),
    },
  });
}

/** A confirm dialog to render and the function that opens it. */
export function useConfirm(): [ReactNode, (confirm: Confirm) => void] {
  const t = useT("admin.products");
  const errorText = useErrorText();
  const undoOf = useUndo();
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState<Confirm>();
  const [busy, setBusy] = useState(false);
  const go = () => {
    if (!shown || busy) return;
    setBusy(true);
    shown.run().then(
      () => {
        toast.success(shown.done, shown.undo && undoOf(shown.undo));
        setOpen(false);
        setBusy(false);
        shown.then?.();
      },
      (e: Error) => {
        toast.error(errorText(e), { duration: TOAST_MS.error });
        setBusy(false);
      },
    );
  };
  const dialog = (
    <ResponsiveDialog
      open={open}
      onOpenChange={(o) => !o && !busy && setOpen(false)}
    >
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader title={shown?.title ?? ""} />
        <ResponsiveDialogBody className="py-5">
          <p className="text-muted-foreground text-sm leading-normal">
            {shown?.text}
          </p>
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter confirm>
          <Button
            size="lg"
            variant={shown?.destructive ? "destructive" : "primary"}
            loading={busy}
            onClick={go}
          >
            {shown?.ok}
          </Button>
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => setOpen(false)}
            className="font-semibold"
          >
            {t("cancelAction")}
          </Button>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
  return [
    dialog,
    (confirm) => {
      setShown(confirm);
      setOpen(true);
    },
  ];
}

/** The confirms of one product's actions, each with its Undo. */
export function useProductConfirms(id: string, name: string) {
  const t = useT("admin.products");
  const action = useProductAction(id);
  const run = (a: ProductAction) => () => action.mutateAsync(a);
  return {
    approve: (by: string | null): Confirm => ({
      title: t("confirm.approveTitle"),
      text: t(by ? "confirm.approveText" : "confirm.approveOwnText", {
        name,
        by: by ?? "",
      }),
      ok: t("approve"),
      run: run({ kind: "approve" }),
      done: by ? t("approved", { by }) : t("approvedOwn"),
      undo: run({ kind: "reopen" }),
    }),
    visibility: (hide: boolean): Confirm => ({
      title: t(hide ? "confirm.hideTitle" : "confirm.showTitle"),
      text: t(hide ? "confirm.hideText" : "confirm.showText", { name }),
      ok: t(hide ? "hide" : "show"),
      destructive: hide,
      run: run({ kind: hide ? "hide" : "unhide" }),
      done: t(hide ? "hidden" : "shown"),
      undo: run({ kind: hide ? "unhide" : "hide" }),
    }),
    color: (value: string, label: string, approve: boolean): Confirm => ({
      title: t(
        approve ? "confirm.colorApproveTitle" : "confirm.colorRejectTitle",
        {
          label,
        },
      ),
      text: t(approve ? "confirm.colorApproveText" : "confirm.colorRejectText"),
      ok: t(approve ? "approve" : "rejectAction"),
      destructive: !approve,
      run: run({ kind: "color", value, approve }),
      done: t(approve ? "colorApproved" : "colorRejected"),
      // A rejected color is gone with its variants and offers.
      undo: approve
        ? run({ kind: "color", value, approve: "reopen" })
        : undefined,
    }),
  };
}
