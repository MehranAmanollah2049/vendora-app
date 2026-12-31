"use client";

import { Switch } from "@base-ui/react/switch";
import { Delete02Icon, Settings02Icon } from "@hugeicons/core-free-icons";
import { useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { EmptyState } from "~/components/empty-state";
import { SwitchTrack } from "~/components/filter-controls";
import { LoadingNumber } from "~/components/loading-number";
import { LoadingText } from "~/components/loading-text";
import { RollingText } from "~/components/rolling-text";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { Swap } from "~/components/swap";
import { useHydrated } from "~/hooks/use-hydrated";
import { useNow } from "~/hooks/use-now";
import { useRouter } from "~/i18n/navigation";
import { dirOf, type Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { api } from "~/lib/api-client";
import { formatDayTime } from "~/lib/dates";
import { moneyText, parseMoney } from "~/lib/money";
import { formatNumber, toAsciiDigits } from "~/lib/numbers";
import { cn } from "~/lib/utils";
import {
  adminKeys,
  resetDemo,
  resetStoryTimer,
  runStories,
  useAdminSettings,
  useSaveSettings,
  useStoryGenerator,
  useVendoraStore,
} from "~/modules/admin/queries";
import type { AdminSettings, StoryGenerator } from "~/modules/admin/types";
import { storyKeys } from "~/modules/stories/keys";
import { useErrorText } from "~/modules/auth/use-error-text";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Input } from "~/ui/input";
import { Skeleton } from "~/ui/skeleton";
import { TOAST_MS } from "~/ui/sonner";
import { useWaitingCount } from "~/widgets/admin-shell/auto-process";
import { PanelPage } from "~/widgets/account-shell/panel-page";
import { Field, MoneyInput } from "~/views/seller/sell-product-view";
import { Chips, Panel, RETURNS } from "~/views/seller/store-view";

import { PANEL } from "./dashboard-view";
import { useConfirm, useUndo } from "./product-parts";

const PHRASE = "RESET";

type Form = {
  auto: boolean;
  interval: string;
  rate: string;
  fee: string;
  free: string;
  timeout: string;
  storyEvery: number;
  returnDays: number;
};

const formOf = (s: AdminSettings, returnDays: number): Form => ({
  auto: s.autoProcess.enabled,
  interval: String(s.autoProcess.intervalSec),
  // 0.05 → "5"; one decimal at most.
  rate: String(Math.round(s.commissionRate * 1000) / 10),
  fee: moneyText(s.shippingFee),
  free: moneyText(s.freeShippingOver),
  timeout: String(s.paymentTimeoutMin),
  storyEvery: s.storyEveryHours,
  returnDays,
});

const int = (text: string) => {
  const clean = toAsciiDigits(text).trim();
  return /^\d+$/.test(clean) ? Number(clean) : null;
};
const inRange = (n: number | null, min: number, max: number) =>
  n !== null && n >= min && n <= max;

/** What the form says, as the API wants it, and what is wrong with it. */
function read(f: Form) {
  const rate = Number(toAsciiDigits(f.rate).trim());
  const values = {
    intervalSec: int(f.interval),
    commissionRate: f.rate.trim() === "" ? NaN : rate / 100,
    shippingFee: parseMoney(f.fee),
    freeShippingOver: f.free.trim() === "" ? null : parseMoney(f.free),
    paymentTimeoutMin: int(f.timeout),
  };
  return {
    values,
    bad: {
      interval: !inRange(values.intervalSec, 5, 3600),
      rate: !(rate >= 0 && rate <= 50) || f.rate.trim() === "",
      fee: values.shippingFee === null,
      free: f.free.trim() !== "" && values.freeShippingOver === null,
      timeout: !inRange(values.paymentTimeoutMin, 5, 120),
    },
  };
}

/** Only what changed, so a save never overwrites another admin's edit. */
function patchOf(saved: AdminSettings, f: Form) {
  const { values: v } = read(f);
  const patch: Partial<AdminSettings> & {
    autoProcess?: Partial<AdminSettings["autoProcess"]>;
  } = {};
  const auto: Partial<AdminSettings["autoProcess"]> = {};
  if (f.auto !== saved.autoProcess.enabled) auto.enabled = f.auto;
  if (v.intervalSec !== saved.autoProcess.intervalSec)
    auto.intervalSec = v.intervalSec!;
  if (Object.keys(auto).length)
    patch.autoProcess = auto as AdminSettings["autoProcess"];
  if (Math.abs(v.commissionRate - saved.commissionRate) > 1e-9)
    patch.commissionRate = v.commissionRate;
  if (v.shippingFee !== saved.shippingFee) patch.shippingFee = v.shippingFee!;
  if (v.freeShippingOver !== saved.freeShippingOver)
    patch.freeShippingOver = v.freeShippingOver;
  if (v.paymentTimeoutMin !== saved.paymentTimeoutMin)
    patch.paymentTimeoutMin = v.paymentTimeoutMin!;
  if (f.storyEvery !== saved.storyEveryHours)
    patch.storyEveryHours = f.storyEvery;
  return patch;
}

/**
 * Settings (10O, PRD §12.8, boards `AdminSettings`, `MobileAdminSettings`):
 * Auto-process (switch + interval), money (commission, shipping fee, free
 * shipping, payment timeout), the Vendora store's Returns, and Reset demo
 * data. "Save changes" sits in the title row ("All changes saved" /
 * "You have unsaved changes"); on phones it is the fixed bottom bar.
 */
export function AdminSettingsView() {
  const t = useT("admin.settings");
  const hydrated = useHydrated();
  const errorText = useErrorText();
  const undoOf = useUndo();
  const everyName = useEveryName();
  const settings = useAdminSettings();
  const vendora = useVendoraStore();
  // Asked for with the page, so its panel opens with the rest.
  useStoryGenerator();
  const save = useSaveSettings();
  const saved = settings.data;
  const returnDays = vendora.data?.returnDays;
  const [draft, setDraft] = useState<Form | null>(null);
  const [tried, setTried] = useState(false);
  const ready = saved && returnDays !== undefined;
  const form = ready ? (draft ?? formOf(saved, returnDays)) : null;
  const patch = ready && form ? patchOf(saved, form) : {};
  const returnsChanged = !!form && form.returnDays !== returnDays;
  const bad = form ? read(form).bad : null;
  const dirty =
    !!form &&
    JSON.stringify(form) !== JSON.stringify(formOf(saved!, returnDays!));
  const edit = (change: Partial<Form>) =>
    form && setDraft({ ...form, ...change });

  const onSave = () => {
    if (!dirty || !saved || !form || save.isPending) return;
    if (bad && Object.values(bad).some(Boolean)) return setTried(true);
    const before = saved;
    const beforeDays = returnDays;
    const autoChanged = patch.autoProcess?.enabled !== undefined;
    // Only the story gap: its own words, not "new orders use them".
    const storiesOnly =
      !returnsChanged &&
      Object.keys(patch).length === 1 &&
      patch.storyEveryHours !== undefined;
    save.mutate(
      {
        ...(Object.keys(patch).length > 0 && { settings: patch }),
        ...(returnsChanged && { returnDays: form.returnDays }),
      },
      {
        onSuccess: () => {
          setDraft(null);
          setTried(false);
          toast.success(
            autoChanged
              ? t(form.auto ? "autoOn" : "autoOff")
              : storiesOnly
                ? t("stories.saved", { every: everyName(form.storyEvery) })
                : t("saved"),
            undoOf(() =>
              Promise.all([
                api.patch<unknown>("/admin/settings", {
                  autoProcess: before.autoProcess,
                  commissionRate: before.commissionRate,
                  shippingFee: before.shippingFee,
                  freeShippingOver: before.freeShippingOver,
                  paymentTimeoutMin: before.paymentTimeoutMin,
                  storyEveryHours: before.storyEveryHours,
                }),
                returnsChanged &&
                  api.patch<unknown>("/admin/vendora/store", {
                    returnDays: beforeDays,
                  }),
              ]),
            ),
          );
        },
        onError: (e) => toast.error(errorText(e), { duration: TOAST_MS.error }),
      },
    );
  };

  const status = !form ? undefined : dirty ? t("unsaved") : t("allSaved");
  const saveButton = (
    <Button
      disabled={!hydrated || !dirty}
      loading={save.isPending}
      onClick={onSave}
    >
      {t("save")}
    </Button>
  );
  const failed = settings.isError || vendora.isError;

  return (
    <PanelPage
      title={t("title")}
      back="/admin"
      heading={
        <div className="flex items-start justify-between gap-4 max-md:hidden">
          <div>
            <h1 className="text-[26px] font-bold">{t("title")}</h1>
            <p className="text-muted-foreground mt-1 text-sm">{t("intro")}</p>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <span className="text-muted-foreground text-[13px]">
              <LoadingText text={status} className="w-28" />
            </span>
            {saveButton}
          </div>
        </div>
      }
    >
      <Swap
        id={form ? "ready" : failed ? "error" : "loading"}
        className="flex flex-col pb-4 md:gap-5 md:pt-5"
      >
        {form && bad ? (
          <Fields form={form} bad={tried ? bad : null} edit={edit} />
        ) : failed ? (
          <section className={PANEL}>
            <EmptyState
              size="sm"
              icon={Settings02Icon}
              title={t("loadFailed")}
              action={
                <Button
                  variant="secondary"
                  onClick={() => {
                    void settings.refetch();
                    void vendora.refetch();
                  }}
                >
                  {t("retry")}
                </Button>
              }
            />
          </section>
        ) : (
          <SettingsSkeleton />
        )}
      </Swap>
      <div
        data-action-bar
        className="bg-background border-border fixed inset-x-0 bottom-0 z-30 flex items-center gap-3 border-t px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] md:hidden"
      >
        <span className="text-muted-foreground min-w-0 flex-1 truncate text-[13px]">
          <LoadingText text={status} className="w-28" />
        </span>
        {saveButton}
      </div>
    </PanelPage>
  );
}

function Fields({
  form,
  bad,
  edit,
}: {
  form: Form;
  /** Shown once a save was tried. */
  bad: ReturnType<typeof read>["bad"] | null;
  edit: (change: Partial<Form>) => void;
}) {
  const t = useT("admin.settings");
  const ts = useT("seller.store");
  const waiting = useWaitingCount();
  const unit = (
    id: string,
    value: string,
    set: (v: string) => void,
    after: string,
    wrong: boolean,
  ) => (
    <span
      className={cn(
        "bg-input focus-within:border-foreground focus-within:bg-background flex h-11 items-center gap-1.5 rounded-lg border border-transparent px-3.5 transition-[background-color,border-color] duration-200",
        wrong && "border-brand focus-within:border-brand",
      )}
    >
      <input
        id={id}
        inputMode="decimal"
        autoComplete="off"
        value={value}
        aria-invalid={wrong}
        aria-describedby={wrong ? `${id}-error` : undefined}
        onChange={(e) => set(e.target.value)}
        className="min-w-0 flex-1 bg-transparent text-base font-semibold outline-none sm:text-sm"
      />
      <span aria-hidden className="text-faint text-sm">
        {after}
      </span>
    </span>
  );
  return (
    <>
      <Panel title={t("auto.title")} line={t("auto.line")}>
        <Switch.Root
          checked={form.auto}
          onCheckedChange={(auto) => edit({ auto })}
          nativeButton
          render={<button type="button" />}
          className="group/row flex w-full items-center justify-between gap-4 rounded-lg text-start outline-none"
        >
          <span className="flex min-w-0 flex-col gap-0.5">
            <b className="text-sm font-semibold">{t("auto.timer")}</b>
            <small className="text-muted-foreground text-[13px]">
              <LoadingText
                text={
                  waiting === undefined
                    ? undefined
                    : t("auto.waiting", { count: waiting })
                }
                className="w-32"
              />
            </small>
          </span>
          <SwitchTrack />
        </Switch.Root>
        <div className="grid gap-5 md:grid-cols-2">
          <Field
            id="s-int"
            label={t("auto.every")}
            error={bad?.interval ? t("errors.interval") : undefined}
          >
            {unit(
              "s-int",
              form.interval,
              (interval) => edit({ interval }),
              t("auto.seconds"),
              !!bad?.interval,
            )}
          </Field>
          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="text-sm font-semibold">{t("auto.moves")}</span>
            <span className="text-muted-foreground text-[13px] leading-[1.45]">
              {t("auto.movesList")}
            </span>
          </div>
        </div>
      </Panel>

      <Panel title={t("money.title")} line={t("money.line")}>
        <div className="grid gap-5 md:grid-cols-2">
          <Field
            id="s-rate"
            label={t("money.commission")}
            error={bad?.rate ? t("errors.rate") : undefined}
          >
            {unit(
              "s-rate",
              form.rate,
              (rate) => edit({ rate }),
              "%",
              !!bad?.rate,
            )}
          </Field>
          <Field
            id="s-fee"
            label={t("money.fee")}
            error={bad?.fee ? t("errors.money") : undefined}
          >
            <MoneyInput
              id="s-fee"
              value={form.fee}
              bad={!!bad?.fee}
              onChange={(fee) => edit({ fee })}
            />
          </Field>
          <Field
            id="s-free"
            label={t("money.free")}
            optional
            error={bad?.free ? t("errors.free") : undefined}
          >
            <MoneyInput
              id="s-free"
              value={form.free}
              bad={!!bad?.free}
              onChange={(free) => edit({ free })}
            />
            <small className="text-muted-foreground text-[13px]">
              {t("money.freeHint")}
            </small>
          </Field>
          <Field
            id="s-to"
            label={t("money.timeout")}
            error={bad?.timeout ? t("errors.timeout") : undefined}
          >
            {unit(
              "s-to",
              form.timeout,
              (timeout) => edit({ timeout }),
              t("money.minutes"),
              !!bad?.timeout,
            )}
          </Field>
        </div>
      </Panel>

      <Panel title={t("vendora.title")} line={t("vendora.line")}>
        <Chips
          label={ts("returns")}
          hint={t("vendora.returnsHint")}
          options={RETURNS}
          value={form.returnDays as (typeof RETURNS)[number]}
          onChange={(returnDays) => edit({ returnDays })}
          name={(days) =>
            days === 0 ? ts("noReturns") : ts("days", { count: days })
          }
        />
      </Panel>

      <StoryGeneratorPanel
        every={form.storyEvery}
        onEvery={(storyEvery) => edit({ storyEvery })}
      />

      <DemoReset />
    </>
  );
}

// The server's batch (auto-stories.service.ts): 1–3 stories a store, each
// ending 24 hours after it was posted.
const BATCH = { min: 1, max: 3, hours: 24 };
/** Hours between batches: the 12-hourly tick writes them, so 12-hour steps. */
const EVERY = [12, 24, 36, 48, 72] as const;

/** "12 hours", "1.5 days": a gap between story batches. */
function useEveryName() {
  const t = useT("admin.settings.stories");
  const locale = useLocale() as Locale;
  // `days` formatted here: ICU's `#` writes "1.5" with a Latin point in fa.
  return (hours: number) =>
    hours < 24
      ? t("everyHours", { count: hours })
      : t("everyDays", {
          count: hours / 24,
          days: formatNumber(hours / 24, locale),
        });
}

/** The story generator: how often it posts (saved with the rest), when the
 * next batch comes, the last one, how many stories are live, and Run now. */
function StoryGeneratorPanel({
  every,
  onEvery,
}: {
  every: number;
  onEvery: (hours: number) => void;
}) {
  const t = useT("admin.settings.stories");
  const locale = useLocale() as Locale;
  const queryClient = useQueryClient();
  const { data } = useStoryGenerator();
  const [confirmDialog, confirm] = useConfirm();
  const everyName = useEveryName();
  // What the server uses, not an unsaved pick.
  const saved = data?.everyHours ?? every;
  // The server answers with the new status: shown at once, no refetch.
  const show = (status: StoryGenerator) =>
    queryClient.setQueryData(adminKeys.storyGenerator, status);
  // Run now is an extra batch, apart from the schedule; Reset timer moves
  // only the schedule. Neither can be taken back, so both ask first.
  const run = () =>
    confirm({
      title: t("runTitle"),
      text: t("runText", { hours: BATCH.hours }),
      ok: t("runOk"),
      run: () =>
        runStories().then(({ status }) => {
          show(status);
          // The new stories, in every row.
          void queryClient.invalidateQueries({ queryKey: storyKeys.all });
        }),
      done: t("ran"),
    });
  const reset = () =>
    confirm({
      title: t("resetTitle"),
      text: t("resetText", { every: everyName(saved) }),
      ok: t("resetOk"),
      run: () => resetStoryTimer().then(show),
      done: t("resetDone", { every: everyName(saved) }),
    });
  const actions = (className?: string) => (
    <div className={cn("flex gap-2", className)}>
      <Button variant="secondary" className="flex-1" onClick={reset}>
        {t("reset")}
      </Button>
      <Button variant="secondary" className="flex-1" onClick={run}>
        {t("run")}
      </Button>
    </div>
  );
  // Read only: on desktop grey fields the size of an input (the board's
  // facts); on phones plain settings rows, label first, value at the end.
  const fact = (label: string, value: ReactNode) => (
    <div className="flex min-h-11 min-w-0 items-center justify-between gap-3 md:min-h-0 md:flex-col md:items-stretch md:justify-start md:gap-1.5">
      <span className="text-muted-foreground md:text-foreground shrink-0 text-sm md:font-semibold">
        {label}
      </span>
      <span className="md:bg-input md:text-foreground/80 flex min-w-0 items-center gap-1.5 truncate text-sm font-semibold md:h-11 md:rounded-lg md:px-3.5 md:font-normal">
        {value}
      </span>
    </div>
  );
  return (
    <Panel title={t("title")} line={t("line", BATCH)} action={actions()}>
      <Chips
        label={t("every")}
        hint={t("everyHint")}
        options={EVERY}
        value={every as (typeof EVERY)[number]}
        onChange={onEvery}
        name={everyName}
      />
      <div className="divide-border -my-1.5 grid divide-y md:my-0 md:grid-cols-3 md:gap-4 md:divide-y-0">
        {fact(
          t("next"),
          <span className="flex min-w-0 flex-col items-end gap-0.5 md:flex-row md:items-center md:gap-2">
            <b className="font-semibold">
              <NextBatchIn at={data?.nextAt} />
            </b>
            <span className="text-muted-foreground truncate text-xs font-normal md:text-sm">
              <LoadingText
                text={data && formatDayTime(data.nextAt, locale)}
                className="w-20"
              />
            </span>
          </span>,
        )}
        {fact(
          t("last"),
          <LoadingText
            text={
              data &&
              (data.lastAt ? formatDayTime(data.lastAt, locale) : t("never"))
            }
            className="w-24"
          />,
        )}
        {fact(t("live"), <LoadingNumber value={data?.live} />)}
      </div>
      <div className="flex flex-col gap-2 md:hidden">
        {actions()}
        <small className="text-muted-foreground text-[13px] leading-[1.45]">
          {t("runHint")}
        </small>
      </div>
      {confirmDialog}
    </Panel>
  );
}

/** "11h:32m:05s" until the next batch, its digits rolling as they change;
 * its own component so the clock re-renders only it. */
function NextBatchIn({ at }: { at: string | undefined }) {
  const t = useT("admin.settings.stories");
  const locale = useLocale() as Locale;
  const now = useNow();
  if (!at || now === null)
    return <LoadingText text={undefined} className="w-24" />;
  const left = Math.ceil(Date.parse(at) / 1000) - now;
  if (left <= 0) return <span>{t("due")}</span>;
  // Unit letters only left to right: in RTL text they flip around the
  // digits, so those languages get a plain clock, as the deals clock.
  const units = dirOf(locale) === "ltr";
  const part = (n: number, unit: "h" | "m" | "s", digits = 2) =>
    formatNumber(n, locale, { minimumIntegerDigits: digits }) +
    (units ? t(`unit.${unit}`) : "");
  return (
    <RollingText
      text={[
        part(Math.floor(left / 3600), "h", 1),
        part(Math.floor(left / 60) % 60, "m"),
        part(left % 60, "s"),
      ].join(":")}
    />
  );
}

/** "Reset demo data": a red section; the dialog wants the phrase typed. */
function DemoReset() {
  const t = useT("admin.settings.reset");
  const errorText = useErrorText();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const ok = typed.trim().toUpperCase() === PHRASE;
  const router = useRouter();
  const queryClient = useQueryClient();
  const run = () => {
    if (!ok || busy) return;
    setBusy(true);
    resetDemo().then(
      // Everyone is signed out and every cached answer is old: start again
      // from the sign-in page.
      () => {
        queryClient.clear();
        router.replace("/login");
      },
      (e: Error) => {
        setBusy(false);
        toast.error(errorText(e), { duration: TOAST_MS.error });
      },
    );
  };
  return (
    <section
      aria-label={t("title")}
      className={cn(
        PANEL,
        "flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between md:p-5",
      )}
    >
      <span className="flex min-w-0 flex-col gap-0.5">
        <b className="text-sm font-semibold">{t("title")}</b>
        <small className="text-muted-foreground text-[13px] leading-[1.45]">
          {t("line")}
        </small>
      </span>
      <Button
        variant="secondary"
        icon={<IconDelete />}
        className="text-link shrink-0"
        onClick={() => setOpen(true)}
      >
        {t("button")}
      </Button>
      <ResponsiveDialog
        open={open}
        onOpenChange={(o) => {
          if (o || busy) return;
          setOpen(false);
          setTyped("");
        }}
      >
        <ResponsiveDialogContent>
          <ResponsiveDialogHeader title={t("confirmTitle")} />
          <ResponsiveDialogBody className="gap-4 py-5">
            <p className="text-muted-foreground text-sm leading-normal">
              {t("confirmText")}
            </p>
            <Field id="reset-phrase" label={t("phrase", { phrase: PHRASE })}>
              <Input
                id="reset-phrase"
                dir="ltr"
                autoComplete="off"
                value={typed}
                placeholder={PHRASE}
                onChange={(e) => setTyped(e.target.value)}
              />
            </Field>
          </ResponsiveDialogBody>
          <ResponsiveDialogFooter confirm>
            <Button
              size="lg"
              variant="destructive"
              aria-disabled={!ok}
              loading={busy}
              onClick={run}
            >
              {t("ok")}
            </Button>
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setOpen(false);
                setTyped("");
              }}
              className="font-semibold"
            >
              {t("cancel")}
            </Button>
          </ResponsiveDialogFooter>
        </ResponsiveDialogContent>
      </ResponsiveDialog>
    </section>
  );
}

const IconDelete = () => <Icon icon={Delete02Icon} />;

function SettingsSkeleton(): ReactNode {
  return (
    <div aria-hidden className="flex flex-col md:gap-5">
      {[2, 4, 1].map((fields, i) => (
        <div key={i} className={cn(PANEL, "flex flex-col gap-4 p-4 md:p-5")}>
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-3.5 w-64" />
          <div className="grid gap-4 md:grid-cols-2">
            {Array.from({ length: fields }, (_, j) => (
              <div key={j} className="flex flex-col gap-2">
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="h-11 w-full rounded-lg" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
