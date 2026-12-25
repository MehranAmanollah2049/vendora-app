"use client";

import {
  ComputerIcon,
  LockPasswordIcon,
  Mail01Icon,
  SmartPhone01Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { zodResolver } from "@hookform/resolvers/zod";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useLocale } from "next-intl";
import { useEffect, useState, type ReactNode } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { LoadingText } from "~/components/loading-text";
import { GoogleIcon, TelegramIcon } from "~/components/brand-icons";
import { FieldError } from "~/components/field-error";
import { ImageUpload, type ImageValue } from "~/components/image-upload";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { Swap } from "~/components/swap";
import { useT } from "~/i18n/use-t";
import { useTimeAgo } from "~/i18n/use-time-ago";
import { useAtNow } from "~/hooks/use-now";
import { API_BASE, ApiError } from "~/lib/api-client";
import {
  loadTelegramLogin,
  requestTelegramToken,
  TelegramPopupBlockedError,
} from "~/lib/telegram";
import { cn } from "~/lib/utils";
import { Initials } from "~/modules/auth/components/initials";
import {
  useChangeEmail,
  useChangePassword,
  useConnectTelegram,
  useDisconnect,
  useEndSession,
  useForgotPassword,
  useLogoutOthers,
  useMe,
  useSaveProfile,
  useSecurity,
  useSessions,
} from "~/modules/auth/queries";
import { loginSchema, resetSchema } from "~/modules/auth/schemas";
import type { MySession, Security, User } from "~/modules/auth/types";
import { useEnsureVerified } from "~/modules/auth/use-ensure-verified";
import { useErrorText } from "~/modules/auth/use-error-text";
import {
  useLiveSessions,
  type LiveSessions,
} from "~/modules/realtime/presence";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Input } from "~/ui/input";
import { PanelPage } from "~/widgets/account-shell/panel-page";

import {
  ACTION,
  LABEL,
  LATER,
  PANEL,
  ROW,
  Row,
  RowSkeleton,
  TILE,
} from "./profile-parts";
import { TwoFactorRows } from "./two-factor-rows";

/**
 * Profile & security (PRD §12.6, boards `AccountProfile`,
 * `MobileAccountProfile`): the profile card, one sign-in & security list
 * (email, password, Google, Telegram) and the devices. Changes open dialogs.
 */
export function ProfileView() {
  const t = useT("shell");
  const user = useMe().data ?? undefined;
  useGoogleResult();
  return (
    <PanelPage title={t("profile")}>
      <div className="flex flex-col md:gap-5 md:pt-5">
        <ProfileCard user={user} />
        <SecurityPanel email={user?.email} />
        <SessionsPanel />
      </div>
    </PanelPage>
  );
}

/** A panel's title row; `action` sits at its end. */
function PanelHead({
  title,
  line,
  action,
}: {
  title: string;
  line: string;
  action?: ReactNode;
}) {
  return (
    <div className="md:border-border flex items-center gap-3 px-4 pt-4 pb-1 md:min-h-[60px] md:border-b md:px-5 md:py-4">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 md:gap-1">
        <h2 className="text-[15px] font-bold md:text-[17px]">{title}</h2>
        <p className="text-muted-foreground text-[13px] leading-[1.45]">
          {line}
        </p>
      </div>
      {action}
    </div>
  );
}

/** `?google=connected|failed`, where the trip to Google ends: said once. */
function useGoogleResult() {
  const t = useT("account.profile");
  useEffect(() => {
    const url = new URL(window.location.href);
    const result = url.searchParams.get("google");
    // Sent back to pass the check first: `SecurityRows` asks for it.
    if (!result || result === "verify") return;
    if (result === "connected")
      toast.success(t("connectedToast", { provider: "Google" }));
    else toast.error(t("googleFailed"));
    url.searchParams.delete("google");
    window.history.replaceState(window.history.state, "", url);
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/** The person's own card: never a skeleton, their name fades in. */
function ProfileCard({ user }: { user: User | undefined }) {
  const t = useT("account.profile");
  const ensure = useEnsureVerified();
  const [open, setOpen] = useState(false);
  return (
    <section aria-label={t("profile")} className={PANEL}>
      <div className="flex items-center gap-3.5 p-4 md:gap-4 md:p-5">
        <Initials
          name={user?.name}
          src={user?.avatarUrl}
          className="size-14 text-[19px] md:size-[72px] md:text-2xl"
        />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="font-display min-h-6 truncate text-[17px] font-bold">
            <LoadingText text={user?.name} className="w-36" />
          </span>
          <span className="text-muted-foreground text-[13px] leading-[1.45]">
            {t("photoLine")}
          </span>
        </span>
        <Button
          variant="secondary"
          size="sm"
          className={ACTION}
          disabled={!user}
          onClick={async () => (await ensure()) && setOpen(true)}
        >
          {t("editProfile")}
        </Button>
      </div>
      {user && (
        <EditProfileDialog user={user} open={open} onOpenChange={setOpen} />
      )}
    </section>
  );
}

function EditProfileDialog({
  user,
  open,
  onOpenChange,
}: {
  user: User;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useT("account.profile");
  const errorText = useErrorText();
  const save = useSaveProfile();
  const saved: ImageValue | null = user.avatarUrl
    ? { url: user.avatarUrl }
    : null;
  const [name, setName] = useState(user.name);
  const [photo, setPhoto] = useState(saved);
  const nameOk = name.trim().length >= 2;
  const dirty = name.trim() !== user.name || photo?.url !== saved?.url;

  const onSave = () => {
    if (!dirty || !nameOk || save.isPending) return;
    save.mutate(
      {
        name: name.trim(),
        photo: photo?.url === saved?.url ? undefined : (photo?.file ?? null),
      },
      {
        onSuccess: () => {
          onOpenChange(false);
          toast.success(t("saved"));
        },
        onError: (error) => toast.error(errorText(error)),
      },
    );
  };

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={(isOpen) => {
        if (isOpen) return;
        setName(user.name);
        setPhoto(saved);
      }}
    >
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader title={t("editProfile")} />
        <ResponsiveDialogBody>
          <div className="flex flex-col gap-1.5">
            <span className={LABEL}>{t("photo")}</span>
            <ImageUpload
              value={photo}
              onChange={setPhoto}
              label={t("photo")}
              round
            />
          </div>
          <label className="flex flex-col gap-1.5">
            <span className={LABEL}>{t("name")}</span>
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoComplete="name"
              maxLength={80}
              aria-invalid={!nameOk}
            />
          </label>
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter>
          <Button
            size="lg"
            onClick={onSave}
            disabled={!dirty || !nameOk}
            loading={save.isPending}
          >
            {t("save")}
          </Button>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

/** Email, password, the connected accounts, two-factor sign-in and the
 * passkeys in one list. Changes ask "Confirm it's you" first when the
 * account has 2FA or a passkey (PRD §5). */
function SecurityPanel({ email }: { email: string | undefined }) {
  const t = useT("account.profile");
  const ensure = useEnsureVerified();
  const [emailOpen, setEmailOpen] = useState(false);
  const data = useSecurity().data;
  return (
    <section aria-label={t("security")} className={PANEL}>
      <PanelHead
        title={t("security")}
        line={t(data?.twoFactor ? "passwordLineApp" : "passwordLine")}
      />
      <ul className="flex flex-col">
        <Row
          icon={<Icon icon={Mail01Icon} />}
          title={
            <>
              {t("email")}
              <span className="text-ok inline-flex shrink-0 items-center gap-1 text-xs font-semibold">
                <Icon icon={Tick02Icon} size={14} />
                {t("verified")}
              </span>
            </>
          }
          action={
            <Button
              variant="secondary"
              size="sm"
              className={ACTION}
              disabled={!email}
              onClick={async () => (await ensure()) && setEmailOpen(true)}
            >
              {t("change")}
            </Button>
          }
        >
          <bdi dir="ltr" className="min-w-0 truncate">
            <LoadingText text={email} className="w-48" />
          </bdi>
        </Row>
      </ul>
      <Swap id={data ? "ready" : "loading"}>
        {data ? (
          <SecurityRows security={data} email={email} />
        ) : (
          <ul className={LATER}>
            {[0, 1, 2].map((i) => (
              <RowSkeleton key={i} />
            ))}
          </ul>
        )}
      </Swap>
      {email && (
        <EmailDialog
          email={email}
          open={emailOpen}
          onOpenChange={setEmailOpen}
        />
      )}
    </section>
  );
}

const emailSchema = z.object({ newEmail: loginSchema.shape.email });

/** The address change: the form, then "Check your inbox". */
function EmailDialog({
  email,
  open,
  onOpenChange,
}: {
  email: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useT("account.profile");
  const tf = useT("auth.fields");
  const errorText = useErrorText();
  const change = useChangeEmail();
  const [sentTo, setSentTo] = useState<string>();
  const {
    register,
    handleSubmit,
    setError,
    reset,
    control,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(emailSchema),
    defaultValues: { newEmail: "" },
  });
  const filled = !!useWatch({ control, name: "newEmail" }).trim();

  const onSend = handleSubmit(({ newEmail }) => {
    if (change.isPending) return;
    change.mutate(newEmail, {
      onSuccess: () => setSentTo(newEmail),
      onError: (error) => {
        const key =
          error instanceof ApiError &&
          (error.code === "EMAIL_TAKEN"
            ? "emailTaken"
            : error.fieldErrors.newEmail && "sameEmail");
        if (key) setError("newEmail", { message: key }, { shouldFocus: true });
        else toast.error(errorText(error));
      },
    });
  });
  // The server's refusals are keys of `account.profile`, the form's own of
  // `auth.fields`.
  const key = errors.newEmail?.message;
  const message =
    key &&
    (key === "emailTaken" || key === "sameEmail"
      ? t(key)
      : tf(key as "emailInvalid"));

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={(isOpen) => {
        if (isOpen) return;
        reset();
        setSentTo(undefined);
      }}
    >
      <ResponsiveDialogContent>
        {sentTo ? (
          <>
            <ResponsiveDialogHeader title={t("checkInbox")} />
            <ResponsiveDialogBody>
              <p className="text-muted-foreground text-sm leading-[1.55]">
                {t.rich("sentBody", {
                  b: () => (
                    <bdi dir="ltr" className="text-foreground font-semibold">
                      {sentTo}
                    </bdi>
                  ),
                })}
              </p>
            </ResponsiveDialogBody>
            <ResponsiveDialogFooter>
              <Button size="lg" onClick={() => onOpenChange(false)}>
                {t("done")}
              </Button>
            </ResponsiveDialogFooter>
          </>
        ) : (
          <form onSubmit={onSend} noValidate className="contents">
            <ResponsiveDialogHeader title={t("changeEmail")} />
            <ResponsiveDialogBody>
              <p className="text-muted-foreground text-sm leading-[1.55]">
                {t.rich("emailBody", {
                  b: () => (
                    <bdi dir="ltr" className="text-foreground font-medium">
                      {email}
                    </bdi>
                  ),
                })}
              </p>
              <div className="flex flex-col">
                <label className="flex flex-col gap-1.5">
                  <span className={LABEL}>{t("newEmail")}</span>
                  <Input
                    {...register("newEmail")}
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    aria-invalid={!!message}
                    aria-describedby="new-email-error"
                  />
                </label>
                <FieldError id="new-email-error" message={message} />
              </div>
            </ResponsiveDialogBody>
            <ResponsiveDialogFooter>
              <Button
                type="submit"
                size="lg"
                disabled={!filled}
                loading={change.isPending}
              >
                {t("sendLink")}
              </Button>
            </ResponsiveDialogFooter>
          </form>
        )}
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

/** Password, Google and Telegram: they wait for `GET /me/security`. */
function SecurityRows({
  security,
  email,
}: {
  security: Security;
  email: string | undefined;
}) {
  const t = useT("account.profile");
  const ta = useT("auth.errors");
  const errorText = useErrorText();
  const locale = useLocale();
  const forgot = useForgotPassword();
  const disconnect = useDisconnect();
  const connectTelegram = useConnectTelegram();
  const ensure = useEnsureVerified();
  const [busy, setBusy] = useState<"google" | "telegram">();
  const [pwOpen, setPwOpen] = useState(false);

  // Loaded ahead, so the click can open Telegram's popup at once.
  useEffect(() => {
    if (!security.telegram) loadTelegramLogin().catch(() => undefined);
  }, [security.telegram]);

  const off = async (provider: "google" | "telegram", name: string) => {
    if (!(await ensure())) return;
    setBusy(provider);
    disconnect.mutate(provider, {
      onSuccess: () =>
        toast.success(t("disconnectedToast", { provider: name })),
      onError: (error) => toast.error(errorText(error)),
      onSettled: () => setBusy(undefined),
    });
  };
  const onTelegram = async () => {
    if (!(await ensure())) return;
    setBusy("telegram");
    try {
      const idToken = await requestTelegramToken(await loadTelegramLogin());
      if (idToken) {
        await connectTelegram.mutateAsync(idToken);
        toast.success(t("connectedToast", { provider: "Telegram" }));
      }
    } catch (error) {
      toast.error(
        error instanceof TelegramPopupBlockedError
          ? ta("popupBlocked")
          : error instanceof ApiError &&
              error.code === "TELEGRAM_ALREADY_LINKED"
            ? t("telegramTaken")
            : errorText(error),
      );
    } finally {
      setBusy(undefined);
    }
  };
  const onGoogle = async () => {
    if (!(await ensure())) return;
    // A page navigation: Google brings the person back here. The API, not a
    // page: the router can't go there.
    setBusy("google");
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(
      `${API_BASE}/auth/google/link?${new URLSearchParams({ locale })}`,
    );
  };
  // An account made with Google sets its first password by email.
  const onSetPassword = () =>
    email &&
    forgot.mutate(
      { email },
      {
        onSuccess: () => toast.success(t("setPasswordSent", { email })),
        onError: (error) => toast.error(errorText(error)),
      },
    );

  // Back from `GET /auth/google/link` without a recent check: pass it, then
  // go to Google again.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("google") !== "verify") return;
    // After this commit, so the check's dialog is mounted.
    const timer = setTimeout(() => {
      url.searchParams.delete("google");
      window.history.replaceState(window.history.state, "", url);
      void onGoogle();
    });
    return () => clearTimeout(timer);
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const telegramName = security.telegram?.username;
  const connection = (
    provider: "google" | "telegram",
    name: string,
    on: boolean,
    onConnect: () => void,
  ) => (
    <Button
      variant="secondary"
      size="sm"
      className={ACTION}
      loading={busy === provider}
      onClick={() => !busy && (on ? void off(provider, name) : onConnect())}
    >
      {on ? t("disconnect") : t("connect")}
    </Button>
  );

  return (
    <ul className={LATER}>
      <Row
        icon={<Icon icon={LockPasswordIcon} />}
        title={t("password")}
        action={
          <Button
            variant="secondary"
            size="sm"
            className={ACTION}
            loading={forgot.isPending}
            onClick={async () =>
              security.hasPassword
                ? (await ensure()) && setPwOpen(true)
                : onSetPassword()
            }
          >
            {security.hasPassword ? t("change") : t("setPassword")}
          </Button>
        }
      >
        {security.hasPassword ? t("passwordSet") : t("noPassword")}
      </Row>
      <Row
        icon={<GoogleIcon />}
        title="Google"
        action={connection(
          "google",
          "Google",
          security.google,
          () => void onGoogle(),
        )}
      >
        <bdi className={cn("truncate", security.google && "text-ok")}>
          {security.google ? t("isConnected") : t("notConnected")}
        </bdi>
      </Row>
      <Row
        icon={<TelegramIcon />}
        title="Telegram"
        action={connection(
          "telegram",
          "Telegram",
          !!security.telegram,
          () => void onTelegram(),
        )}
      >
        <bdi className={cn("truncate", security.telegram && "text-ok")}>
          {!security.telegram
            ? t("notConnected")
            : telegramName
              ? t("connectedAs", { name: `@${telegramName}` })
              : t("isConnected")}
        </bdi>
      </Row>
      <TwoFactorRows security={security} />
      {security.hasPassword && (
        <PasswordDialog
          open={pwOpen}
          onOpenChange={setPwOpen}
          email={email ?? ""}
        />
      )}
    </ul>
  );
}

const passwordSchema = (email: string) =>
  z
    .object({ current: z.string().min(1, "currentMissing") })
    .and(resetSchema(email));

type PasswordValues = z.input<ReturnType<typeof passwordSchema>>;

function PasswordDialog({
  open,
  onOpenChange,
  email,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  email: string;
}) {
  const t = useT("account.profile");
  const tf = useT("auth.fields");
  const errorText = useErrorText();
  const change = useChangePassword();
  const {
    register,
    handleSubmit,
    setError,
    reset,
    control,
    formState: { errors },
  } = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema(email)),
    defaultValues: { current: "", password: "", confirm: "" },
  });
  const filled = useWatch({
    control,
    name: ["current", "password", "confirm"],
  }).every(Boolean);

  const onSubmit = handleSubmit((values) => {
    if (change.isPending) return;
    change.mutate(
      { currentPassword: values.current, newPassword: values.password },
      {
        onSuccess: () => {
          onOpenChange(false);
          toast.success(t("updated"));
        },
        onError: (error) => {
          const fields = error instanceof ApiError ? error.fieldErrors : {};
          if (fields.currentPassword) {
            setError(
              "current",
              { message: "wrongCurrent" },
              { shouldFocus: true },
            );
          } else if (fields.newPassword) {
            setError(
              "password",
              {
                message: /aren't using/.test(fields.newPassword)
                  ? "samePassword"
                  : "passwordCommon",
              },
              { shouldFocus: true },
            );
          } else toast.error(errorText(error));
        },
      },
    );
  });
  // Keys of `account.profile` for this dialog's own, else of `auth.fields`.
  const message = (field: keyof PasswordValues) => {
    const key = errors[field]?.message;
    if (!key) return undefined;
    return ["currentMissing", "wrongCurrent", "samePassword"].includes(key)
      ? t(key as "currentMissing")
      : tf(key as "passwordShort");
  };
  const field = (
    name: keyof PasswordValues,
    label: string,
    placeholder: string,
    autoComplete: string,
  ) => (
    <div className="flex flex-col">
      <label className="flex flex-col gap-1.5">
        <span className={LABEL}>{label}</span>
        <Input
          {...register(name)}
          type="password"
          autoComplete={autoComplete}
          placeholder={placeholder}
          aria-invalid={!!errors[name]}
          aria-describedby={`pw-${name}-error`}
        />
      </label>
      <FieldError id={`pw-${name}-error`} message={message(name)} />
    </div>
  );

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={(isOpen) => !isOpen && reset()}
    >
      <ResponsiveDialogContent>
        <form onSubmit={onSubmit} noValidate className="contents">
          <ResponsiveDialogHeader title={t("changePassword")} />
          <ResponsiveDialogBody>
            <p className="text-muted-foreground text-sm">{t("passwordLine")}</p>
            {field(
              "current",
              t("current"),
              t("currentHint"),
              "current-password",
            )}
            {field("password", tf("newPassword"), t("newHint"), "new-password")}
            {field("confirm", t("repeat"), t("repeatHint"), "new-password")}
          </ResponsiveDialogBody>
          <ResponsiveDialogFooter>
            <Button
              type="submit"
              size="lg"
              disabled={!filled}
              loading={change.isPending}
            >
              {t("update")}
            </Button>
          </ResponsiveDialogFooter>
        </form>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

const EASE = [0.2, 0.8, 0.2, 1] as const;

/** When a session was last seen: its last request, or the moment its tab
 * closed if that came later (presence). */
const seenAt = (s: MySession, live: LiveSessions) =>
  Math.max(Date.parse(s.lastUsedAt), live.leftAt.get(s.id) ?? 0);

/** This device always first, then the ones active now, then the rest by
 * when they were last seen (owner, 2026-12-25). */
export function bySeen(sessions: MySession[], live: LiveSessions) {
  const rank = (s: MySession) =>
    s.current ? 0 : live.online.has(s.id) ? 1 : 2;
  return [...sessions].sort(
    (a, b) => rank(a) - rank(b) || seenAt(b, live) - seenAt(a, live),
  );
}

function SessionsPanel() {
  const t = useT("account.profile");
  const ensure = useEnsureVerified();
  const sessions = useSessions();
  const live = useLiveSessions();
  const data = sessions.data && bySeen(sessions.data, live);
  const [confirming, setConfirming] = useState(false);
  return (
    <section aria-label={t("sessions")} className={PANEL}>
      <PanelHead
        title={t("sessions")}
        line={t("sessionsLine")}
        action={
          data?.some((s) => !s.current) && (
            <Button
              variant="danger"
              size="sm"
              className="shrink-0"
              onClick={async () => (await ensure()) && setConfirming(true)}
            >
              {t("outOthersOk")}
            </Button>
          )
        }
      />
      <Swap id={data ? "ready" : sessions.isError ? "error" : "loading"}>
        {data ? (
          <ul className="flex flex-col">
            {data.map((session) => (
              <SessionRow key={session.id} session={session} />
            ))}
          </ul>
        ) : sessions.isError ? (
          <div className="flex items-center justify-between gap-3 px-4 py-3.5 md:px-5 md:py-4">
            <span className="text-muted-foreground text-sm">
              {t("loadFailed")}
            </span>
            <Button
              variant="secondary"
              size="sm"
              loading={sessions.isFetching}
              onClick={() => void sessions.refetch()}
            >
              {t("retry")}
            </Button>
          </div>
        ) : (
          <ul className="flex flex-col">
            {[0, 1].map((i) => (
              <RowSkeleton key={i} />
            ))}
          </ul>
        )}
      </Swap>
      <SignOutOthers open={confirming} onOpenChange={setConfirming} />
    </section>
  );
}

function SessionRow({ session }: { session: MySession }) {
  const t = useT("account.profile");
  const ensure = useEnsureVerified();
  const errorText = useErrorText();
  const timeAgo = useTimeAgo();
  const end = useEndSession();
  const reduce = useReducedMotion();
  // Live: every device with a tab open shows "Active now"; one that leaves
  // turns "Last active 1 min" and counts on (owner, 2026-12-25).
  const live = useLiveSessions();
  const active = session.current || live.online.has(session.id);
  const seen = seenAt(session, live);
  const when = useAtNow(() => timeAgo(new Date(seen).toISOString()), "");
  const phone = /iPhone|Android|iPad|Mobile/i.test(session.device);
  return (
    // Glides to its new place when its status reorders the list.
    <motion.li
      layout={reduce ? false : "position"}
      transition={{ duration: reduce ? 0 : 0.3, ease: EASE }}
      className={ROW}
    >
      <span className={cn(TILE, "text-foreground/80")}>
        <Icon icon={phone ? SmartPhone01Icon : ComputerIcon} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex min-w-0 items-center gap-2 text-sm font-medium">
          <bdi dir="ltr" className="truncate">
            {session.device}
          </bdi>
          {session.current && (
            <span className="pill-center bg-muted text-badge-text h-5 shrink-0 rounded-full px-[7px] text-[11px] font-semibold">
              {t("thisDevice")}
            </span>
          )}
        </span>
        <span
          className={cn(
            "text-[13px] transition-colors duration-200 md:text-sm",
            active ? "text-ok font-medium" : "text-muted-foreground",
          )}
        >
          <StatusText
            text={
              active
                ? t("activeNow")
                : when
                  ? t("lastActive", { when })
                  : undefined
            }
          />
        </span>
      </span>
      {!session.current && (
        <Button
          variant="secondary"
          size="sm"
          className={ACTION}
          loading={end.isPending}
          onClick={async () =>
            !end.isPending &&
            (await ensure()) &&
            end.mutate(session.id, {
              onSuccess: () =>
                toast.success(t("signedOutOf", { device: session.device })),
              onError: (error) => toast.error(errorText(error)),
            })
          }
        >
          {t("signOut")}
        </Button>
      )}
    </motion.li>
  );
}

/** A session's status line: a new one ("Active now", "Last active 2 min")
 * slides up into place and the old one out, without fading (PRD §14.1).
 * The first text replaces its skeleton in place, as `LoadingText` does. */
function StatusText({ text }: { text: string | undefined }) {
  const reduce = useReducedMotion();
  const [first, setFirst] = useState(text);
  if (first === undefined && text !== undefined) setFirst(text);
  return (
    <span className="relative block overflow-hidden">
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={text === undefined || text === first ? "first" : text}
          initial={{ y: "100%" }}
          animate={{ y: 0 }}
          exit={{ y: "-100%" }}
          transition={{ duration: reduce ? 0 : 0.25, ease: EASE }}
          className="block truncate"
        >
          <LoadingText text={text} className="w-28" />
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

function SignOutOthers({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useT("account.profile");
  const errorText = useErrorText();
  const out = useLogoutOthers();
  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader title={t("outOthersTitle")} />
        <ResponsiveDialogBody>
          <p className="text-muted-foreground text-sm leading-[1.55]">
            {t("outOthersBody")}
          </p>
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter confirm>
          <Button
            variant="destructive"
            loading={out.isPending}
            onClick={() =>
              !out.isPending &&
              out.mutate(undefined, {
                onSuccess: () => {
                  onOpenChange(false);
                  toast.success(t("outOthersDone"));
                },
                onError: (error) => toast.error(errorText(error)),
              })
            }
          >
            {t("outOthersOk")}
          </Button>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {t("cancel")}
          </Button>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
