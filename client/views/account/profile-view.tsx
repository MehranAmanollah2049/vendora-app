"use client";

import {
  ComputerIcon,
  Logout03Icon,
  MailValidation01Icon,
  SmartPhone01Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale } from "next-intl";
import { useEffect, useState, type ReactNode } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { GoogleIcon, TelegramIcon } from "~/components/brand-icons";
import { Collapse } from "~/components/collapse";
import { FieldError } from "~/components/field-error";
import { ImageUpload, type ImageValue } from "~/components/image-upload";
import { LANGUAGES } from "~/components/language-button";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { ResponsiveSelect } from "~/components/responsive-select";
import { Swap } from "~/components/swap";
import { usePathname, useRouter } from "~/i18n/navigation";
import { routing, type Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { useTimeAgo } from "~/i18n/use-time-ago";
import { API_BASE, ApiError } from "~/lib/api-client";
import {
  loadTelegramLogin,
  requestTelegramToken,
  TelegramPopupBlockedError,
} from "~/lib/telegram";
import { cn } from "~/lib/utils";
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
import { useErrorText } from "~/modules/auth/use-error-text";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Input } from "~/ui/input";
import { Skeleton } from "~/ui/skeleton";
import { PanelPage } from "~/widgets/account-shell/panel-page";

const LABEL = "text-sm font-semibold";
/** A bordered row on desktop; bare inside the phone card. */
const ROW =
  "flex min-h-12 items-center gap-3 text-[15px] md:min-h-[46px] md:rounded-xl md:border md:border-border md:ps-3.5 md:pe-1.5";
/** Connected account and session tiles. */
const TILE = "bg-muted grid size-10 shrink-0 place-items-center rounded-xl";

/**
 * Profile & security (PRD §12.6, boards `AccountProfile`,
 * `MobileAccountProfile`): full-width panels for the profile, email,
 * password, connected accounts and devices. On phones each one is a white
 * card on the grey page (iPhone-Settings style), its title inside.
 */
export function ProfileView() {
  const t = useT("shell");
  const user = useMe().data ?? undefined;
  useGoogleResult();
  return (
    <div data-grouped className="flex flex-1 flex-col max-md:pb-4">
      <PanelPage title={t("profile")}>
        <div className="flex flex-col gap-4 max-md:pt-4 md:gap-5 md:pt-5">
          {user ? (
            <ProfilePanel key={user.id} user={user} />
          ) : (
            <ProfileSkeleton />
          )}
          <EmailPanel email={user?.email} />
          <SecurityPanels email={user?.email} />
          <SessionsPanel />
        </div>
      </PanelPage>
    </div>
  );
}

/** Only while the profile itself loads, right after signing in. */
function ProfileSkeleton() {
  const t = useT("account.profile");
  return (
    <Panel title={t("profile")} line={t("profileLine")}>
      <Skeleton className="h-32 w-full rounded-xl" />
      <div className="grid gap-4 md:grid-cols-2">
        <Skeleton className="h-11 rounded-lg" />
        <Skeleton className="h-11 rounded-lg" />
      </div>
    </Panel>
  );
}

/** One section: a white card with its title and line (PRD §12.6). */
function Panel({
  title,
  line,
  children,
}: {
  title: string;
  line: string;
  children: ReactNode;
}) {
  return (
    <section className="bg-background md:border-border mx-4 min-w-0 rounded-[14px] md:mx-0 md:rounded-2xl md:border">
      <div className="md:border-border flex flex-col gap-0.5 px-4 pt-4 md:min-h-[60px] md:justify-center md:gap-1 md:border-b md:px-5 md:py-4">
        <h2 className="text-[15px] font-bold md:text-[17px]">{title}</h2>
        <p className="text-muted-foreground text-[13px] leading-[1.45]">
          {line}
        </p>
      </div>
      <div className="flex flex-col gap-4 px-4 pt-3 pb-4 md:p-5">
        {children}
      </div>
    </section>
  );
}

/** `?google=connected|failed`, where the trip to Google ends: said once. */
function useGoogleResult() {
  const t = useT("account.profile");
  useEffect(() => {
    const url = new URL(window.location.href);
    const result = url.searchParams.get("google");
    if (!result) return;
    if (result === "connected")
      toast.success(t("connectedToast", { provider: "Google" }));
    else toast.error(t("googleFailed"));
    url.searchParams.delete("google");
    window.history.replaceState(window.history.state, "", url);
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

function ProfilePanel({ user }: { user: User }) {
  const t = useT("account.profile");
  const errorText = useErrorText();
  const router = useRouter();
  const pathname = usePathname();
  const save = useSaveProfile();
  const [name, setName] = useState(user.name);
  const [locale, setLocale] = useState<Locale>(user.locale);
  const saved: ImageValue | null = user.avatarUrl
    ? { url: user.avatarUrl }
    : null;
  const [photo, setPhoto] = useState(saved);
  const nameOk = name.trim().length >= 2;
  const dirty =
    name.trim() !== user.name ||
    locale !== user.locale ||
    photo?.url !== saved?.url;

  const onSave = () => {
    if (!dirty || !nameOk || save.isPending) return;
    save.mutate(
      {
        name: name.trim(),
        locale,
        photo: photo?.url === saved?.url ? undefined : (photo?.file ?? null),
      },
      {
        onSuccess: () => {
          toast.success(t("saved"));
          if (locale !== user.locale) router.replace(pathname, { locale });
        },
        onError: (error) => toast.error(errorText(error)),
      },
    );
  };

  return (
    <Panel title={t("profile")} line={t("profileLine")}>
      <div className="flex flex-col gap-1.5">
        <span className={LABEL}>
          {t("photo")}{" "}
          <span className="text-faint font-normal">{t("optional")}</span>
        </span>
        <ImageUpload
          value={photo}
          onChange={setPhoto}
          label={t("photo")}
          round
        />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <label className="flex min-w-0 flex-col gap-1.5">
          <span className={LABEL}>{t("name")}</span>
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="name"
            maxLength={80}
            aria-invalid={!nameOk}
          />
        </label>
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className={LABEL}>{t("language")}</span>
          <ResponsiveSelect
            value={locale}
            onValueChange={(value) => setLocale(value as Locale)}
            label={t("language")}
            options={routing.locales.map((value) => ({
              value,
              label: LANGUAGES[value].name,
            }))}
          />
          <span className="text-muted-foreground text-[13px]">
            {t("languageHint")}
          </span>
        </div>
      </div>
      <div>
        <Button
          onClick={onSave}
          disabled={!dirty || !nameOk}
          loading={save.isPending}
          className="max-md:w-full"
        >
          {t("save")}
        </Button>
      </div>
    </Panel>
  );
}

const emailSchema = z.object({ newEmail: loginSchema.shape.email });

function EmailPanel({ email }: { email: string | undefined }) {
  const t = useT("account.profile");
  const tf = useT("auth.fields");
  const errorText = useErrorText();
  const pending = useSecurity().data?.emailChange;
  const change = useChangeEmail();
  const [editing, setEditing] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(emailSchema),
    defaultValues: { newEmail: "" },
  });

  const onSend = handleSubmit(({ newEmail }) => {
    if (change.isPending) return;
    change.mutate(newEmail, {
      onSuccess: () => {
        setEditing(false);
        reset();
      },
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
    <Panel title={t("email")} line={t("emailLine")}>
      <div className={cn(ROW, "max-md:flex-wrap")}>
        <bdi dir="ltr" className="min-w-0 flex-1 truncate text-start">
          {email}
        </bdi>
        <span className="text-ok inline-flex shrink-0 items-center gap-1 text-xs font-semibold max-md:order-3 max-md:basis-full">
          <Icon icon={Tick02Icon} size={14} />
          {t("verified")}
        </span>
        {!editing && (
          <Button
            variant="secondary"
            size="sm"
            className="h-[34px]"
            onClick={() => setEditing(true)}
          >
            {t("change")}
          </Button>
        )}
      </div>
      <Collapse show={editing}>
        <form onSubmit={onSend} className="flex flex-col gap-4" noValidate>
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
          <div className="flex gap-2.5 max-md:[&>*]:flex-1">
            <Button type="submit" loading={change.isPending}>
              {t("send")}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setEditing(false);
                reset();
              }}
            >
              {t("cancel")}
            </Button>
          </div>
        </form>
      </Collapse>
      <Collapse show={!!pending && !editing}>
        <p className="bg-ok/10 text-ok flex items-center gap-2 rounded-xl px-3.5 py-3 text-[13px] font-medium md:text-sm">
          <Icon icon={MailValidation01Icon} size={18} className="shrink-0" />
          <span>
            {t.rich("sent", {
              b: () => (
                <bdi dir="ltr" className="font-semibold">
                  {pending?.email}
                </bdi>
              ),
            })}
          </span>
        </p>
      </Collapse>
    </Panel>
  );
}

/** Password and connected accounts: both wait for `GET /me/security`. */
function SecurityPanels({ email }: { email: string | undefined }) {
  const t = useT("account.profile");
  const security = useSecurity();
  const data = security.data;
  return (
    <>
      <Panel title={t("password")} line={t("passwordLine")}>
        <Swap id={data ? "ready" : "loading"}>
          {data ? (
            <PasswordRow hasPassword={data.hasPassword} email={email} />
          ) : (
            <Skeleton className="h-12 w-full rounded-xl md:h-[46px]" />
          )}
        </Swap>
      </Panel>
      <Panel title={t("connected")} line={t("connectedLine")}>
        <Swap id={data ? "ready" : "loading"}>
          {data ? (
            <Connections security={data} />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              <Skeleton className="h-[70px] rounded-[14px]" />
              <Skeleton className="h-[70px] rounded-[14px]" />
            </div>
          )}
        </Swap>
      </Panel>
    </>
  );
}

function PasswordRow({
  hasPassword,
  email,
}: {
  hasPassword: boolean;
  email: string | undefined;
}) {
  const t = useT("account.profile");
  const errorText = useErrorText();
  const forgot = useForgotPassword();
  const [open, setOpen] = useState(false);
  if (!hasPassword) {
    // An account made with Google sets its first password by email.
    return (
      <div className={ROW}>
        <span className="text-muted-foreground min-w-0 flex-1 truncate">
          {t("noPassword")}
        </span>
        <Button
          variant="secondary"
          size="sm"
          className="h-[34px]"
          loading={forgot.isPending}
          onClick={() =>
            email &&
            forgot.mutate(
              { email },
              {
                onSuccess: () => toast.success(t("setPasswordSent", { email })),
                onError: (error) => toast.error(errorText(error)),
              },
            )
          }
        >
          {t("setPassword")}
        </Button>
      </div>
    );
  }
  return (
    <div className={ROW}>
      <span
        aria-label={t("passwordSet")}
        className="min-w-0 flex-1 tracking-[.2em]"
      >
        ••••••••••
      </span>
      <Button
        variant="secondary"
        size="sm"
        className="h-[34px]"
        onClick={() => setOpen(true)}
      >
        {t("changePassword")}
      </Button>
      <PasswordDialog open={open} onOpenChange={setOpen} email={email ?? ""} />
    </div>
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

function Connections({ security }: { security: Security }) {
  const t = useT("account.profile");
  const ta = useT("auth.errors");
  const errorText = useErrorText();
  const locale = useLocale();
  const disconnect = useDisconnect();
  const connectTelegram = useConnectTelegram();
  const [busy, setBusy] = useState<"google" | "telegram">();

  // Loaded ahead, so the click can open Telegram's popup at once.
  useEffect(() => {
    if (!security.telegram) loadTelegramLogin().catch(() => undefined);
  }, [security.telegram]);

  const off = (provider: "google" | "telegram", name: string) => {
    setBusy(provider);
    disconnect.mutate(provider, {
      onSuccess: () =>
        toast.success(t("disconnectedToast", { provider: name })),
      onError: (error) => toast.error(errorText(error)),
      onSettled: () => setBusy(undefined),
    });
  };
  const onTelegram = async () => {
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

  const telegramName = security.telegram?.username;
  return (
    <div className="max-md:divide-border grid gap-3 max-md:-mx-4 max-md:-my-3 max-md:gap-0 max-md:divide-y md:grid-cols-2">
      <Connection
        icon={<GoogleIcon />}
        name="Google"
        on={security.google}
        status={security.google ? t("isConnected") : t("notConnected")}
        busy={busy === "google"}
        onConnect={() => {
          // A page navigation: Google brings the person back here. The API,
          // not a page: the router can't go there.
          setBusy("google");
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          window.location.assign(
            `${API_BASE}/auth/google/link?${new URLSearchParams({ locale })}`,
          );
        }}
        onDisconnect={() => off("google", "Google")}
      />
      <Connection
        icon={<TelegramIcon />}
        name="Telegram"
        on={!!security.telegram}
        status={
          !security.telegram
            ? t("notConnected")
            : telegramName
              ? t("connectedAs", { name: `@${telegramName}` })
              : t("isConnected")
        }
        busy={busy === "telegram"}
        onConnect={() => void onTelegram()}
        onDisconnect={() => off("telegram", "Telegram")}
      />
    </div>
  );
}

function Connection({
  icon,
  name,
  on,
  status,
  busy,
  onConnect,
  onDisconnect,
}: {
  icon: ReactNode;
  name: string;
  on: boolean;
  status: string;
  busy: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
}) {
  const t = useT("account.profile");
  return (
    <div className="md:border-border flex min-w-0 items-center gap-3 px-4 py-3 md:gap-3.5 md:rounded-[14px] md:border md:py-3.5">
      <span className={TILE}>{icon}</span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[15px] font-semibold">{name}</span>
        <bdi
          className={cn(
            "truncate text-start text-[13px]",
            on ? "text-ok" : "text-muted-foreground",
          )}
        >
          {status}
        </bdi>
      </span>
      <Button
        variant="secondary"
        size="sm"
        className="h-[34px]"
        loading={busy}
        onClick={() => !busy && (on ? onDisconnect() : onConnect())}
      >
        {on ? t("disconnect") : t("connect")}
      </Button>
    </div>
  );
}

function SessionsPanel() {
  const t = useT("account.profile");
  const sessions = useSessions();
  const data = sessions.data;
  const [confirming, setConfirming] = useState(false);
  return (
    <Panel title={t("sessions")} line={t("sessionsLine")}>
      <Swap id={data ? "ready" : sessions.isError ? "error" : "loading"}>
        {data ? (
          <div className="flex flex-col gap-4">
            <ul className="divide-border flex flex-col divide-y max-md:-mx-4">
              {data.map((session) => (
                <SessionRow key={session.id} session={session} />
              ))}
            </ul>
            {data.some((s) => !s.current) && (
              <div>
                <Button
                  variant="secondary"
                  icon={<Icon icon={Logout03Icon} size={18} />}
                  className="text-link max-md:w-full"
                  onClick={() => setConfirming(true)}
                >
                  {t("outOthers")}
                </Button>
              </div>
            )}
            <SignOutOthers open={confirming} onOpenChange={setConfirming} />
          </div>
        ) : sessions.isError ? (
          <div className="flex items-center justify-between gap-3">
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
          <div className="flex flex-col gap-5">
            {[0, 1].map((i) => (
              <div key={i} className="flex items-center gap-3.5">
                <Skeleton className="size-10 rounded-xl" />
                <div className="flex flex-1 flex-col gap-2">
                  <Skeleton className="h-3.5 w-40" />
                  <Skeleton className="h-3 w-24" />
                </div>
              </div>
            ))}
          </div>
        )}
      </Swap>
    </Panel>
  );
}

function SessionRow({ session }: { session: MySession }) {
  const t = useT("account.profile");
  const errorText = useErrorText();
  const timeAgo = useTimeAgo();
  const end = useEndSession();
  const phone = /iPhone|Android|iPad|Mobile/i.test(session.device);
  return (
    <li className="flex items-center gap-3.5 py-3.5 first:pt-0 max-md:px-4 max-md:first:pt-1 md:last:pb-0">
      <span className={cn(TILE, "text-foreground/80")}>
        <Icon icon={phone ? SmartPhone01Icon : ComputerIcon} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex min-w-0 items-center gap-2 text-sm font-semibold">
          <bdi dir="ltr" className="truncate">
            {session.device}
          </bdi>
          {session.current && (
            <span className="bg-muted text-badge-text inline-flex h-5 shrink-0 items-center rounded-full px-[7px] text-[11px] leading-none font-semibold">
              {t("thisDevice")}
            </span>
          )}
        </span>
        <span
          className={cn(
            "text-[13px]",
            session.current ? "text-ok font-medium" : "text-muted-foreground",
          )}
        >
          {session.current
            ? t("activeNow")
            : t("lastActive", { when: timeAgo(session.lastUsedAt) })}
        </span>
      </span>
      {!session.current && (
        <Button
          variant="secondary"
          size="sm"
          className="h-[34px]"
          loading={end.isPending}
          onClick={() =>
            !end.isPending &&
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
    </li>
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
