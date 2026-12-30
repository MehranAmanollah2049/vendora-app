"use client";

import {
  Add01Icon,
  Alert02Icon,
  Copy01Icon,
  Delete02Icon,
  Download04Icon,
  FaceIdIcon,
  PencilEdit02Icon,
  PrinterIcon,
  SecurityCheckIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { startRegistration } from "@simplewebauthn/browser";
import { useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { CODE_LENGTH, CodeInput } from "~/components/code-input";
import { FieldError } from "~/components/field-error";
import { LoadingText } from "~/components/loading-text";
import { QrCode } from "~/components/qr-code";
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
import { useTimeAgo } from "~/i18n/use-time-ago";
import { ApiError } from "~/lib/api-client";
import { formatDate } from "~/lib/dates";
import { cn } from "~/lib/utils";
import { localizeDigits } from "~/lib/numbers";
import {
  addPasskey,
  passkeyOptions,
  removePasskey,
  renamePasskey,
} from "~/modules/auth/api";
import { PasskeyPrompt } from "~/modules/auth/components/passkey-prompt";
import {
  authKeys,
  useDisableTwoFactor,
  useEnableTwoFactor,
  useNewRecoveryCodes,
  usePasskeys,
  useRefreshPasskeys,
  useRemovePasskey,
  useRenamePasskey,
  useStartTwoFactorSetup,
} from "~/modules/auth/queries";
import type { Passkey, Security } from "~/modules/auth/types";
import { useEnsureVerified } from "~/modules/auth/use-ensure-verified";
import { usePasskeyCeremony } from "~/modules/auth/use-passkey-ceremony";
import { useErrorText } from "~/modules/auth/use-error-text";
import { usePasskeySupport } from "~/modules/auth/use-passkey-support";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Input } from "~/ui/input";
import { Skeleton } from "~/ui/skeleton";
import { TOAST_MS } from "~/ui/sonner";
import { Tooltip, TooltipContent, TooltipTrigger } from "~/ui/tooltip";

import { ACTION, LABEL, Row } from "./profile-parts";

/** An Undo calls the API itself (the dialog may be gone), then the list and
 * the check's methods are read again. */
function useUndo() {
  const queryClient = useQueryClient();
  const errorText = useErrorText();
  return (call: () => Promise<unknown>) =>
    void call()
      .catch((error: unknown) => toast.error(errorText(error)))
      .finally(() =>
        Promise.all([
          queryClient.invalidateQueries({ queryKey: authKeys.passkeys() }),
          queryClient.invalidateQueries({ queryKey: authKeys.security() }),
        ]),
      );
}

/** The server's cap (PRD §7.3): the add control hides when it's reached. */
const MAX_PASSKEYS = 10;
/** From here on the recovery-code count turns amber. */
const LOW_CODES = 3;

type Open = "tfa" | "off" | "passkeys" | "add" | "rename" | "remove";
type TfaStep = "manage" | "setup" | "codes";

/** The "On" mark, like the email row's "Verified". */
function OnBadge({ className }: { className?: string }) {
  const t = useT("account.twoFactor");
  return (
    <span
      className={cn(
        "text-ok inline-flex shrink-0 items-center gap-1 text-xs font-semibold",
        className,
      )}
    >
      <Icon icon={Tick02Icon} size={14} />
      {t("on")}
    </span>
  );
}

/** This device has no face or fingerprint check: a small orange note. */
function NoSupport() {
  const t = useT("account.twoFactor");
  return (
    <span className="text-wait-text inline-flex min-w-0 items-center gap-1.5 text-[13px]">
      <span aria-hidden className="bg-wait size-1.5 shrink-0 rounded-full" />
      <span className="truncate">{t("noSupport")}</span>
    </span>
  );
}

/**
 * Two-factor sign-in and passkeys: two rows of Profile's sign-in list, each
 * with its own dialogs (boards `AccountSecurity`, `AccountTwoFactorManage`,
 * `AccountTwoFactorSetup`, `AccountRecoveryCodes`, `AccountPasskeys`,
 * `AccountAddPasskey`). One dialog shows at a time; the check runs before
 * one opens, so it never opens over them.
 */
export function TwoFactorRows({ security }: { security: Security }) {
  const t = useT("account.twoFactor");
  const ensure = useEnsureVerified();
  const supported = usePasskeySupport();
  const list = usePasskeys().data;
  const [open, setOpen] = useState<Open>();
  const [tfaStep, setTfaStep] = useState<TfaStep>("manage");
  const [target, setTarget] = useState<Passkey>();
  // Whether a passkey dialog came from the list, to go back to it.
  const [fromList, setFromList] = useState(false);
  const on = !!security.twoFactor;
  const left = security.twoFactor?.recoveryCodesLeft ?? 0;

  const show = async (next: Open, step?: TfaStep) => {
    if (!(await ensure())) return;
    if (step) setTfaStep(step);
    setFromList(false);
    setOpen(next);
  };
  const backToList = () => setOpen(fromList ? "passkeys" : undefined);
  // The check may have been cleared by the last change (a passkey added).
  const fromListTo = async (next: Open, passkey?: Passkey) => {
    if (!(await ensure())) return;
    setTarget(passkey);
    setFromList(true);
    setOpen(next);
  };
  const close = (which: Open) => (next: boolean) =>
    !next && open === which && setOpen(undefined);

  const pkLine = list
    ? list.length
      ? `${t("pkCount", { count: list.length })} · ${list.map((p) => p.name).join(", ")}`
      : t("pkLine")
    : undefined;
  const pkShort = list
    ? list.length
      ? t("pkCount", { count: list.length })
      : t("off")
    : undefined;
  const canAdd = supported === true;

  return (
    <>
      <Row
        icon={<Icon icon={SecurityCheckIcon} />}
        title={
          <>
            {t("app")}
            {/* Phones say "On" in the line under it instead. */}
            {on && <OnBadge className="max-md:hidden" />}
          </>
        }
        action={
          <Button
            variant="secondary"
            size="sm"
            className={ACTION}
            onClick={() => void show("tfa", on ? "manage" : "setup")}
          >
            {on ? t("manage") : t("turnOn")}
          </Button>
        }
      >
        {/* Phones show only the state (owner, 2026-12-25). */}
        <span className="min-w-0 truncate max-md:hidden">
          {on ? t("appOn", { left }) : t("appOff")}
        </span>
        <span className={cn("md:hidden", on && "text-ok")}>
          {on ? t("on") : t("off")}
        </span>
      </Row>
      <Row
        icon={<Icon icon={FaceIdIcon} />}
        title={t("passkeys")}
        action={
          list?.length ? (
            <Button
              variant="secondary"
              size="sm"
              className={ACTION}
              onClick={() => void show("passkeys")}
            >
              {t("manage")}
            </Button>
          ) : (
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    variant="secondary"
                    size="sm"
                    className={ACTION}
                    disabled={!list || !canAdd}
                    onClick={() => canAdd && void show("add")}
                  />
                }
              >
                {t("add")}
              </TooltipTrigger>
              {list && supported === false && (
                <TooltipContent>{t("noSupport")}</TooltipContent>
              )}
            </Tooltip>
          )
        }
      >
        <span className="flex min-w-0 flex-col gap-1">
          <span className="min-w-0 truncate max-md:hidden">
            <LoadingText text={pkLine} className="w-44" />
          </span>
          {supported !== false && (
            <span className="md:hidden">
              <LoadingText text={pkShort} className="w-16" />
            </span>
          )}
          {supported === false && <NoSupport />}
        </span>
      </Row>

      <TwoFactorDialog
        open={open === "tfa"}
        onOpenChange={close("tfa")}
        step={tfaStep}
        setStep={setTfaStep}
        left={left}
        onTurnOff={() => setOpen("off")}
      />
      <TurnOffDialog open={open === "off"} onOpenChange={close("off")} />
      <PasskeysDialog
        open={open === "passkeys"}
        onOpenChange={close("passkeys")}
        list={list ?? []}
        canAdd={canAdd}
        onAdd={() => void fromListTo("add")}
        onRename={(passkey) => void fromListTo("rename", passkey)}
        onRemove={(passkey) => void fromListTo("remove", passkey)}
      />
      <AddPasskeyDialog
        open={open === "add"}
        onOpenChange={(next) => !next && open === "add" && backToList()}
        onDone={backToList}
      />
      <RenameDialog
        open={open === "rename"}
        onOpenChange={(next) => !next && open === "rename" && backToList()}
        passkey={target}
        onDone={backToList}
      />
      <RemoveDialog
        open={open === "remove"}
        onOpenChange={(next) => !next && open === "remove" && backToList()}
        passkey={target}
        onDone={backToList}
      />
    </>
  );
}

/** Manage, set up and the recovery codes: one dialog, its steps swapped in
 * place (full screen on phones). */
function TwoFactorDialog({
  open,
  onOpenChange,
  step,
  setStep,
  left,
  onTurnOff,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  step: TfaStep;
  setStep: (step: TfaStep) => void;
  left: number;
  onTurnOff: () => void;
}) {
  const [codes, setCodes] = useState<string[]>([]);
  const showCodes = (next: string[]) => {
    setCodes(next);
    setStep("codes");
  };
  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} full>
      <ResponsiveDialogContent className="sm:max-w-[400px]">
        <Swap id={step} className="flex min-h-0 flex-1 flex-col">
          {step === "manage" ? (
            <ManageStep
              left={left}
              onCodes={showCodes}
              onTurnOff={onTurnOff}
              onDone={() => onOpenChange(false)}
            />
          ) : step === "setup" ? (
            <SetupStep onEnabled={showCodes} />
          ) : (
            <CodesStep codes={codes} onDone={() => onOpenChange(false)} />
          )}
        </Swap>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

function ManageStep({
  left,
  onCodes,
  onTurnOff,
  onDone,
}: {
  left: number;
  onCodes: (codes: string[]) => void;
  onTurnOff: () => void;
  onDone: () => void;
}) {
  const t = useT("account.twoFactor");
  const errorText = useErrorText();
  const renew = useNewRecoveryCodes();
  return (
    <>
      <ResponsiveDialogHeader title={t("app")} />
      <ResponsiveDialogBody>
        <div className="flex items-start gap-3.5">
          <span className="bg-ok/10 text-ok grid size-12 shrink-0 place-items-center rounded-2xl">
            <Icon icon={SecurityCheckIcon} size={24} />
          </span>
          <span className="flex min-w-0 flex-col gap-1 pt-0.5">
            <span className="text-[15px] font-semibold">{t("isOn")}</span>
            <span className="text-muted-foreground text-[13px] leading-[1.45]">
              {t("manageLead")}
            </span>
          </span>
        </div>
        <ul className="border-border divide-border divide-y rounded-2xl border">
          <li className="flex items-center gap-3 px-4 py-3.5">
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-sm font-medium">{t("recoveryCodes")}</span>
              <span
                className={cn(
                  "text-[13px] leading-[1.45]",
                  left <= LOW_CODES
                    ? "text-wait-text"
                    : "text-muted-foreground",
                )}
              >
                {t(left <= LOW_CODES ? "codesLow" : "codesLeft", { left })}
              </span>
            </span>
            <Button
              variant="secondary"
              size="sm"
              className={ACTION}
              loading={renew.isPending}
              onClick={() =>
                !renew.isPending &&
                renew.mutate(undefined, {
                  onSuccess: ({ recoveryCodes }) => onCodes(recoveryCodes),
                  onError: (error) => toast.error(errorText(error)),
                })
              }
            >
              {t("newCodes")}
            </Button>
          </li>
          <li className="flex items-center gap-3 px-4 py-3.5">
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-sm font-medium">{t("offTitleShort")}</span>
              <span className="text-muted-foreground text-[13px] leading-[1.45]">
                {t("offLine")}
              </span>
            </span>
            <Button
              variant="danger"
              size="sm"
              className={ACTION}
              onClick={onTurnOff}
            >
              {t("turnOff")}
            </Button>
          </li>
        </ul>
      </ResponsiveDialogBody>
      <ResponsiveDialogFooter>
        <Button size="lg" onClick={onDone}>
          {t("done")}
        </Button>
      </ResponsiveDialogFooter>
    </>
  );
}

function SetupStep({ onEnabled }: { onEnabled: (codes: string[]) => void }) {
  const t = useT("account.twoFactor");
  const errorText = useErrorText();
  const start = useStartTwoFactorSetup();
  const enable = useEnableTwoFactor();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();
  const [wrong, setWrong] = useState(0);
  const setup = start.data;
  const complete = code.length === CODE_LENGTH;

  useEffect(() => {
    start.mutate(undefined, {
      onError: (err) => toast.error(errorText(err)),
    });
    // A new key each time this step opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = () => {
    if (!complete || !setup || enable.isPending) return;
    enable.mutate(code, {
      onSuccess: ({ recoveryCodes }) => onEnabled(recoveryCodes),
      onError: (err) => {
        if (err instanceof ApiError && err.status === 422) {
          setCode("");
          setWrong((n) => n + 1);
          setError(t("wrongCode"));
        } else toast.error(errorText(err));
      },
    });
  };

  return (
    <form
      noValidate
      className="contents"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <ResponsiveDialogHeader title={t("setupTitle")} />
      <ResponsiveDialogBody>
        {start.isError && (
          <div className="border-border flex items-center justify-between gap-3 rounded-2xl border px-4 py-3.5">
            <span className="text-muted-foreground text-sm">
              {t("setupFailed")}
            </span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className={ACTION}
              onClick={() =>
                start.mutate(undefined, {
                  onError: (err) => toast.error(errorText(err)),
                })
              }
            >
              {t("retry")}
            </Button>
          </div>
        )}
        {/* The QR code and its lines sit centered (owner, 2026-12-25). */}
        <div
          className={cn(
            "border-border flex flex-col items-center gap-4 rounded-2xl border p-4",
            start.isError && "hidden",
          )}
        >
          <div>
            {setup ? (
              <QrCode value={setup.uri} size={168} label={t("qr")} />
            ) : (
              <Skeleton className="size-[168px] rounded-2xl" />
            )}
          </div>
          <div className="flex w-full min-w-0 flex-col gap-3">
            <div className="flex flex-col items-center gap-1 text-center">
              <span className="text-[15px] font-semibold">
                {t("scanTitle")}
              </span>
              <span className="text-muted-foreground text-[13px] leading-[1.45]">
                {t("apps")}
              </span>
            </div>
            <div className="border-border flex flex-col gap-2 border-t pt-3">
              <span className="text-muted-foreground text-center text-xs">
                {t("orKey")}
              </span>
              <div className="bg-muted flex h-11 items-center gap-1 rounded-xl ps-3.5">
                {setup ? (
                  <code
                    dir="ltr"
                    className="text-foreground min-w-0 flex-1 text-xs font-semibold tracking-wide break-all sm:text-[13px]"
                  >
                    {setup.secret}
                  </code>
                ) : (
                  <Skeleton className="h-4 flex-1 rounded-md" />
                )}
                <Button
                  type="button"
                  variant="icon"
                  disabled={!setup}
                  aria-label={t("copyKey")}
                  onClick={() =>
                    setup &&
                    void navigator.clipboard
                      .writeText(setup.secret)
                      .then(() => toast.success(t("keyCopied")))
                  }
                >
                  <Icon icon={Copy01Icon} size={18} />
                </Button>
              </div>
            </div>
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <span className={LABEL}>{t("codeLabel")}</span>
          <div>
            <CodeInput
              label={t("codeLabel")}
              value={code}
              onChange={(next) => {
                setCode(next);
                setError(undefined);
              }}
              readOnly={enable.isPending}
              invalid={!!error}
              shake={wrong}
              describedBy={error ? "tfa-code-error" : undefined}
              compact
            />
          </div>
          <FieldError id="tfa-code-error" message={error} />
        </div>
      </ResponsiveDialogBody>
      <ResponsiveDialogFooter>
        <Button
          type="submit"
          size="lg"
          disabled={!complete || !setup}
          loading={enable.isPending}
        >
          {t("turnOn")}
        </Button>
      </ResponsiveDialogFooter>
    </form>
  );
}

/** Shown once: copy, download or print, then tick that they're saved. */
function CodesStep({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const t = useT("account.twoFactor");
  const locale = useLocale() as Locale;
  const [saved, setSaved] = useState(false);
  const text = `${t("fileTitle")}\n\n${codes.join("\n")}\n`;

  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "vendora-recovery-codes.txt";
    link.click();
    URL.revokeObjectURL(url);
  };
  const print = () => {
    const page = window.open("", "_blank");
    if (!page) return;
    const pre = page.document.createElement("pre");
    pre.textContent = text;
    page.document.body.append(pre);
    page.print();
    page.close();
  };

  return (
    <>
      <ResponsiveDialogHeader title={t("codesTitle")} />
      <ResponsiveDialogBody>
        <div className="bg-wait/12 text-wait-text flex items-start gap-2.5 rounded-xl px-3.5 py-3 text-[13px] leading-[1.45]">
          <Icon icon={Alert02Icon} size={18} className="mt-px shrink-0" />
          <span>
            <span className="font-semibold">{t("codesWarn")}</span>{" "}
            {t("codesLine")}
          </span>
        </div>
        <ol
          aria-label={t("codesTitle")}
          className="border-border bg-muted/50 grid grid-cols-2 gap-x-4 gap-y-3 rounded-2xl border-[1.5px] border-dashed p-4"
        >
          {codes.map((code, i) => (
            <li key={code} className="flex items-baseline gap-2.5">
              <span className="text-faint min-w-[18px] text-end text-xs tabular-nums">
                {localizeDigits(String(i + 1).padStart(2, "0"), locale)}
              </span>
              <code
                dir="ltr"
                className="font-mono text-sm font-semibold tracking-wider"
              >
                {code}
              </code>
            </li>
          ))}
        </ol>
        <div className="flex gap-2 [&>*]:flex-1">
          <Button
            variant="secondary"
            icon={<Icon icon={Copy01Icon} size={16} />}
            onClick={() =>
              void navigator.clipboard
                .writeText(codes.join("\n"))
                .then(() => toast.success(t("codesCopied")))
            }
          >
            {t("copy")}
          </Button>
          <Button
            variant="secondary"
            icon={<Icon icon={Download04Icon} size={16} />}
            onClick={download}
          >
            {t("download")}
          </Button>
          <Button
            variant="secondary"
            icon={<Icon icon={PrinterIcon} size={16} />}
            onClick={print}
          >
            {t("print")}
          </Button>
        </div>
        <label className="flex items-center gap-2.5 text-sm">
          <input
            type="checkbox"
            checked={saved}
            onChange={(event) => setSaved(event.target.checked)}
            className="accent-brand size-[18px] shrink-0"
          />
          {t("savedThem")}
        </label>
      </ResponsiveDialogBody>
      <ResponsiveDialogFooter>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                size="lg"
                className="w-full"
                disabled={!saved}
                onClick={() => saved && onDone()}
              />
            }
          >
            {t("done")}
          </TooltipTrigger>
          {!saved && <TooltipContent>{t("tickFirst")}</TooltipContent>}
        </Tooltip>
      </ResponsiveDialogFooter>
    </>
  );
}

/** Can't be undone (turning it on again needs a new setup): a confirm. */
function TurnOffDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useT("account.twoFactor");
  const errorText = useErrorText();
  const disable = useDisableTwoFactor();
  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialogContent className="sm:max-w-[400px]">
        <ResponsiveDialogHeader title={t("offTitle")} />
        <ResponsiveDialogBody>
          <p className="text-muted-foreground text-sm leading-[1.55]">
            {t("offBody")}
          </p>
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter confirm>
          <Button
            variant="destructive"
            loading={disable.isPending}
            onClick={() =>
              !disable.isPending &&
              disable.mutate(undefined, {
                onSuccess: () => {
                  onOpenChange(false);
                  toast.success(t("offDone"));
                },
                onError: (error) => toast.error(errorText(error)),
              })
            }
          >
            {t("turnOff")}
          </Button>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {t("cancel")}
          </Button>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

function PasskeysDialog({
  open,
  onOpenChange,
  list,
  canAdd,
  onAdd,
  onRename,
  onRemove,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  list: Passkey[];
  canAdd: boolean;
  onAdd: () => void;
  onRename: (passkey: Passkey) => void;
  onRemove: (passkey: Passkey) => void;
}) {
  const t = useT("account.twoFactor");
  const locale = useLocale() as Locale;
  const timeAgo = useTimeAgo();
  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} full>
      <ResponsiveDialogContent className="sm:max-w-[400px]">
        <ResponsiveDialogHeader title={t("passkeys")} />
        <ResponsiveDialogBody>
          <p className="text-muted-foreground text-sm leading-[1.55]">
            {t("passkeysLead")}
          </p>
          <div className="border-border overflow-hidden rounded-2xl border">
            {list.map((passkey) => (
              <div
                key={passkey.id}
                className="border-border flex items-center gap-3 border-b py-2 ps-3.5 pe-1.5"
              >
                <span className="bg-muted grid size-10 shrink-0 place-items-center rounded-xl">
                  <Icon icon={FaceIdIcon} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <bdi className="truncate text-sm font-medium">
                    {passkey.name}
                  </bdi>
                  <span className="text-muted-foreground truncate text-[13px]">
                    {t("added", {
                      date: formatDate(passkey.createdAt, locale),
                    })}
                    {" · "}
                    {passkey.lastUsedAt
                      ? t("used", { when: timeAgo(passkey.lastUsedAt) })
                      : t("notUsed")}
                  </span>
                </span>
                {/* One tight pair: no row gap between them, and the 44px tap
                    areas overlap a little so the icons sit close (owner,
                    2026-12-25). */}
                <span className="flex shrink-0">
                  <Button
                    variant="icon"
                    aria-label={t("renameOne", { name: passkey.name })}
                    onClick={() => onRename(passkey)}
                  >
                    <Icon icon={PencilEdit02Icon} size={18} />
                  </Button>
                  <Button
                    variant="icon"
                    className="-ms-2.5"
                    aria-label={t("removeOne", { name: passkey.name })}
                    onClick={() => onRemove(passkey)}
                  >
                    <Icon icon={Delete02Icon} size={18} />
                  </Button>
                </span>
              </div>
            ))}
            {list.length === 0 && (
              <p className="border-border text-muted-foreground border-b p-3.5 text-[13px] leading-[1.45]">
                {t("pkLine")}
              </p>
            )}
            {!canAdd ? (
              <div className="px-4 py-3.5">
                <NoSupport />
              </div>
            ) : (
              list.length < MAX_PASSKEYS && (
                <Button
                  variant="ghost"
                  onClick={onAdd}
                  icon={<Icon icon={Add01Icon} size={18} />}
                  className="h-[52px] w-full justify-start rounded-none px-4"
                >
                  {t("addHere")}
                </Button>
              )
            )}
          </div>
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter>
          <Button size="lg" onClick={() => onOpenChange(false)}>
            {t("done")}
          </Button>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

/** Starts by itself: the person only answers the device's own prompt. */
function AddPasskeyDialog({
  open,
  onOpenChange,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
}) {
  const t = useT("account.twoFactor");
  // Mounted from opening until the close ends, so it never empties on the
  // way out; each opening starts a new attempt.
  const [run, setRun] = useState(0);
  const [mounted, setMounted] = useState(false);
  if (open && !mounted) {
    setMounted(true);
    setRun((n) => n + 1);
  }
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={(isOpen) => !isOpen && setMounted(false)}
    >
      <ResponsiveDialogContent className="sm:max-w-[400px]">
        <ResponsiveDialogHeader title={t("addTitle")} />
        {mounted && (
          <AddPasskeyBody
            key={run}
            onDone={onDone}
            onClose={() => onOpenChange(false)}
          />
        )}
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

function AddPasskeyBody({
  onDone,
  onClose,
}: {
  onDone: () => void;
  onClose: () => void;
}) {
  const t = useT("account.twoFactor");
  // The device refused after all: the dialog closes and the row shows the
  // disabled button with its warning, no error message (owner, 2026-12-25).
  const supported = usePasskeySupport();
  useEffect(() => {
    if (supported === false) onClose();
  }, [supported, onClose]);
  const undo = useUndo();
  const refresh = useRefreshPasskeys();
  const ceremony = usePasskeyCeremony({
    options: async () => (await passkeyOptions()).options,
    run: async (options) => {
      const passkey = await addPasskey(
        await startRegistration({ optionsJSON: options }),
      );
      void refresh();
      return passkey;
    },
    onDone: (passkey) => {
      onDone();
      toast.success(t("addedToast"), {
        duration: TOAST_MS.undo,
        className: "toast-undo",
        action: {
          label: t("undo"),
          onClick: () => undo(() => removePasskey(passkey.id)),
        },
      });
    },
    auto: true,
  });
  return (
    <ResponsiveDialogBody>
      <PasskeyPrompt
        step={ceremony.step}
        failure={ceremony.failure}
        title={t("adding")}
        text={t("pkLine")}
        // iOS reports a missing iCloud Keychain as a cancel.
        cancelledText={t("pkNotSaved")}
        onStart={ceremony.start}
      />
    </ResponsiveDialogBody>
  );
}

function RenameDialog({
  open,
  onOpenChange,
  passkey,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  passkey: Passkey | undefined;
  onDone: () => void;
}) {
  const t = useT("account.twoFactor");
  const errorText = useErrorText();
  const undo = useUndo();
  const rename = useRenamePasskey();
  const [name, setName] = useState("");
  const [shownFor, setShownFor] = useState<string>();
  if (passkey && open && shownFor !== passkey.id) {
    setShownFor(passkey.id);
    setName(passkey.name);
  }
  const ok = !!name.trim() && name.trim() !== passkey?.name;

  const save = () => {
    if (!passkey || !ok || rename.isPending) return;
    const before = passkey.name;
    rename.mutate(
      { id: passkey.id, name: name.trim() },
      {
        onSuccess: () => {
          onDone();
          toast.success(t("renamed"), {
            duration: TOAST_MS.undo,
            className: "toast-undo",
            action: {
              label: t("undo"),
              onClick: () =>
                undo(() => renamePasskey({ id: passkey.id, name: before })),
            },
          });
        },
        onError: (error) => toast.error(errorText(error)),
      },
    );
  };

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={(isOpen) => !isOpen && setShownFor(undefined)}
    >
      <ResponsiveDialogContent className="sm:max-w-[400px]">
        <form
          noValidate
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <ResponsiveDialogHeader title={t("renameTitle")} />
          <ResponsiveDialogBody>
            <label className="flex flex-col gap-1.5">
              <span className={LABEL}>{t("name")}</span>
              <Input
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={60}
                autoComplete="off"
              />
              <span className="text-faint text-[13px]">{t("nameHint")}</span>
            </label>
          </ResponsiveDialogBody>
          <ResponsiveDialogFooter>
            <Button
              type="submit"
              size="lg"
              disabled={!ok}
              loading={rename.isPending}
            >
              {t("save")}
            </Button>
          </ResponsiveDialogFooter>
        </form>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

/** A removed passkey can't come back (the device must add it again). */
function RemoveDialog({
  open,
  onOpenChange,
  passkey,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  passkey: Passkey | undefined;
  onDone: () => void;
}) {
  const t = useT("account.twoFactor");
  const errorText = useErrorText();
  const remove = useRemovePasskey();
  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialogContent className="sm:max-w-[400px]">
        <ResponsiveDialogHeader
          title={t("removeTitle", { name: passkey?.name ?? "" })}
        />
        <ResponsiveDialogBody>
          <p className="text-muted-foreground text-sm leading-[1.55]">
            {t("removeBody")}
          </p>
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter confirm>
          <Button
            variant="destructive"
            loading={remove.isPending}
            onClick={() =>
              passkey &&
              !remove.isPending &&
              remove.mutate(passkey.id, {
                onSuccess: () => {
                  onDone();
                  toast.success(t("removed"));
                },
                onError: (error) => toast.error(errorText(error)),
              })
            }
          >
            {t("remove")}
          </Button>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {t("cancel")}
          </Button>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
