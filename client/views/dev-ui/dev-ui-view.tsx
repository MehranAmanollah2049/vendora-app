"use client";

import {
  PackageIcon,
  Search01Icon,
  Share08Icon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { AnimatedNumber } from "~/components/animated-number";
import { EmptyState } from "~/components/empty-state";
import { ReactionButton } from "~/components/reaction-button";
import { useT } from "~/i18n/use-t";
import { Logo, LogoMark } from "~/components/logo";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { ResponsiveSelect } from "~/components/responsive-select";
import { StatusBadge, type StatusTone } from "~/components/status-badge";
import { Link } from "~/i18n/navigation";
import { routing, type Locale } from "~/i18n/routing";
import { formatNumber } from "~/lib/numbers";
import { Button } from "~/ui/button";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "~/ui/command";
import { Icon } from "~/ui/icon";
import { Popover, PopoverContent, PopoverTrigger } from "~/ui/popover";
import { Skeleton } from "~/ui/skeleton";
import { TOAST_MS } from "~/ui/sonner";
import { Textarea } from "~/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "~/ui/tooltip";

const TONES: StatusTone[] = ["ok", "progress", "wait", "danger", "off"];
const SORTS = ["popular", "newest", "cheap", "expensive"] as const;
// Country names are data (they come from the API later), not UI copy.
const COUNTRIES = ["Germany", "Iran", "Iraq", "Turkey", "United States"];
// Storage in GB: numbers, so they print in the locale's digits.
const OPTIONS = [128, 256, 512];
// 11 options: a bottom sheet on phones.
const SHOE_SIZES = [36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46];
const MAX_QUESTION = 500;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 sm:gap-4">
      <h2 className="text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/** Every base component and toast scenario, for checking against the
 * canvas boards in LTR and RTL (task 0E.5). Dev only. */
export function DevUiView() {
  const t = useT("devUi");
  const locale = useLocale() as Locale;
  const [saved, setSaved] = useState(false);
  const [vote, setVote] = useState<"like" | "dislike" | null>(null);
  const [count, setCount] = useState(3412);
  const [cents, setCents] = useState(104900);
  const [option, setOption] = useState(OPTIONS[1]);
  const [sort, setSort] = useState<string>(SORTS[0]);
  const [shoe, setShoe] = useState<string | null>(null);
  const [countries, setCountries] = useState<string[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [question, setQuestion] = useState("");

  const scenarios: { key: string; play: () => void }[] = [
    {
      key: "added",
      play: () =>
        toast.success(t("toast.added"), {
          description: t("toast.addedDesc"),
          action: { label: t("toast.viewCart"), onClick: () => {} },
          duration: TOAST_MS.action,
        }),
    },
    { key: "saved", play: () => toast.success(t("toast.saved")) },
    {
      key: "undo",
      play: () =>
        toast.success(t("toast.removed"), {
          action: {
            label: t("toast.undo"),
            onClick: () => toast.success(t("toast.restored")),
          },
          duration: TOAST_MS.undo,
          className: "toast-undo",
        }),
    },
    {
      key: "review",
      play: () =>
        toast.success(t("toast.review"), {
          description: t("toast.reviewDesc"),
        }),
    },
    {
      key: "error",
      play: () =>
        toast.error(t("toast.error"), {
          description: t("toast.errorDesc"),
          action: { label: t("toast.retry"), onClick: () => {} },
          duration: TOAST_MS.error,
        }),
    },
    {
      key: "warning",
      play: () =>
        toast.warning(t("toast.warning"), {
          description: t("toast.warningDesc"),
          duration: TOAST_MS.action,
        }),
    },
    {
      key: "realtime",
      play: () =>
        toast.info(t("toast.shipped"), {
          description: t("toast.shippedDesc"),
          action: { label: t("toast.track"), onClick: () => {} },
          duration: TOAST_MS.action,
        }),
    },
    {
      key: "loading",
      play: () => {
        const id = toast.loading(t("toast.paying"));
        setTimeout(
          () =>
            toast.success(t("toast.paid"), {
              id,
              description: t("toast.paidDesc"),
              duration: TOAST_MS.base,
            }),
          1800,
        );
      },
    },
    { key: "copied", play: () => toast.success(t("toast.copied")) },
  ];

  const toggleCountry = (name: string) =>
    setCountries((list) =>
      list.includes(name) ? list.filter((c) => c !== name) : [...list, name],
    );

  return (
    <main className="mx-auto flex w-full max-w-[1120px] flex-col gap-7 px-4 py-6 pb-32 sm:gap-12 sm:px-8 sm:py-12">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[28px] leading-tight font-bold">{t("title")}</h1>
          <p className="text-muted-foreground text-[15px]">{t("lead")}</p>
        </div>
        <nav className="flex gap-1" aria-label={t("locales")}>
          {routing.locales.map((code) => (
            <Link
              key={code}
              href="/dev/ui"
              locale={code}
              aria-current={code === locale ? "page" : undefined}
              className="pill-center text-muted-foreground hover:bg-muted aria-[current=page]:bg-muted aria-[current=page]:text-foreground h-8 rounded-full px-3 text-[13px] font-medium uppercase transition-colors duration-200"
            >
              {code}
            </Link>
          ))}
        </nav>
      </header>

      <Section title={t("brand")}>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="border-border grid min-h-40 place-items-center rounded-xl border sm:col-span-2">
            <Logo size={48} />
          </div>
          <div className="bg-brand grid min-h-40 place-items-center rounded-xl">
            <LogoMark size={88} tone="inverted" />
          </div>
          <div className="border-border flex min-h-28 items-center justify-center gap-6 rounded-xl border sm:col-span-3">
            <LogoMark size={64} />
            <LogoMark size={40} />
            <LogoMark size={20} />
          </div>
        </div>
      </Section>

      <Section title={t("type")}>
        <div className="flex flex-col gap-2">
          <p className="font-display text-2xl font-bold">{t("typeTitle")}</p>
          <p className="text-[15px]">{t("typeBody")}</p>
          <p className="flex items-center gap-2">
            <span className="font-price pill-center bg-brand text-brand-foreground h-[18px] min-w-[18px] rounded-full px-1.5 text-[11px] font-bold">
              {formatNumber(13, locale)}%
            </span>
            <s className="font-price text-faint text-[13px] font-medium">
              <AnimatedNumber value={119900} money />
            </s>
          </p>
          <p className="font-price text-lg leading-[22px] font-extrabold tracking-[-0.01em]">
            <AnimatedNumber value={104900} money />
          </p>
        </div>
      </Section>

      <Section title={t("buttons")}>
        <div className="flex flex-wrap items-center gap-3">
          <Button>{t("primary")}</Button>
          <Button variant="secondary">{t("secondary")}</Button>
          <Button variant="ghost">{t("ghost")}</Button>
          <Button variant="danger">{t("danger")}</Button>
          <Button variant="chip" size="sm">
            {t("chip", { count: formatNumber(21, locale) })}
          </Button>
          <Tooltip>
            <TooltipTrigger render={<Button disabled />}>
              {t("disabled")}
            </TooltipTrigger>
            <TooltipContent>{t("disabledWhy")}</TooltipContent>
          </Tooltip>
          <ReactionButton
            kind="save"
            on={saved}
            label={t("favorite")}
            onClick={() => setSaved((v) => !v)}
          />
          {(["like", "dislike"] as const).map((kind) => (
            <ReactionButton
              key={kind}
              kind={kind}
              on={vote === kind}
              label={t(kind)}
              onClick={() => setVote((v) => (v === kind ? null : kind))}
            />
          ))}
          <Button variant="icon" aria-label={t("share")}>
            <Icon icon={Share08Icon} />
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button size="sm">{t("primary")}</Button>
          <Button size="sm" variant="secondary">
            {t("secondary")}
          </Button>
        </div>
        <div
          className="flex flex-wrap gap-2"
          role="radiogroup"
          aria-label={t("options")}
        >
          {OPTIONS.map((value) => (
            <Button
              key={value}
              variant="option"
              size="sm"
              role="radio"
              aria-checked={option === value}
              onClick={() => setOption(value)}
            >
              {formatNumber(value, locale)} GB
            </Button>
          ))}
          <Tooltip>
            <TooltipTrigger
              render={<Button variant="option" size="sm" disabled />}
            >
              {formatNumber(1, locale)} TB
            </TooltipTrigger>
            <TooltipContent>{t("disabledWhy")}</TooltipContent>
          </Tooltip>
        </div>
      </Section>

      <Section title={t("badges")}>
        <div className="flex flex-wrap items-center gap-2">
          {TONES.map((tone) => (
            <StatusBadge key={tone} tone={tone} live={tone === "progress"}>
              {t(`badge.${tone}`)}
            </StatusBadge>
          ))}
          <StatusBadge tone="ok" size="sm">
            {t("badge.official")}
          </StatusBadge>
        </div>
      </Section>

      <Section title={t("numbers")}>
        <p className="text-muted-foreground">{t("numbersHint")}</p>
        <div className="flex flex-wrap items-center gap-6">
          <span className="text-2xl font-semibold">
            <AnimatedNumber value={count} />
          </span>
          <span className="font-price text-2xl font-extrabold">
            <AnimatedNumber value={cents} money />
          </span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setCount((n) => n + Math.round(Math.random() * 900));
              setCents((n) =>
                Math.max(0, n + Math.round((Math.random() - 0.5) * 40000)),
              );
            }}
          >
            {t("change")}
          </Button>
        </div>
      </Section>

      <Section title={t("selects")}>
        <div className="grid gap-3 sm:grid-cols-3">
          <ResponsiveSelect
            size="sm"
            label={t("sortBy")}
            value={sort}
            onValueChange={setSort}
            options={SORTS.map((value) => ({
              value,
              label: t(`sort.${value}`),
            }))}
          />
          <ResponsiveSelect
            label={t("shoeSize")}
            placeholder={t("shoeSize")}
            value={shoe}
            onValueChange={setShoe}
            options={SHOE_SIZES.map((n) => ({
              value: String(n),
              label: formatNumber(n, locale),
            }))}
          />
          <Popover>
            <PopoverTrigger
              render={
                <Button
                  variant="secondary"
                  size="sm"
                  className="justify-start"
                />
              }
            >
              <Icon icon={Search01Icon} size={16} />
              {t("countryPick", { count: countries.length })}
            </PopoverTrigger>
            <PopoverContent
              align="start"
              className="w-(--anchor-width) min-w-64"
            >
              <Command>
                <CommandInput placeholder={t("search")} />
                <CommandList>
                  <CommandEmpty>{t("noMatch")}</CommandEmpty>
                  {COUNTRIES.map((name) => (
                    <CommandItem
                      key={name}
                      value={name}
                      checked={countries.includes(name)}
                      onSelect={() => toggleCountry(name)}
                    >
                      {name}
                    </CommandItem>
                  ))}
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>
        </div>
      </Section>

      <Section title={t("skeleton")}>
        <div
          role="status"
          className="border-border grid w-full max-w-60 gap-2.5 rounded-xl border p-4"
        >
          <span className="sr-only">{t("loading")}</span>
          <Skeleton className="aspect-square w-full" />
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-3.5 w-2/3" />
          <div className="flex justify-between">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-4 w-12 rounded-full" />
          </div>
          <Skeleton className="mt-2 h-5 w-24" />
        </div>
      </Section>

      <Section title={t("dialog")}>
        <div>
          <Button variant="secondary" onClick={() => setDialogOpen(true)}>
            {t("ask")}
          </Button>
        </div>
        <ResponsiveDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          onOpenChangeComplete={(open) => !open && setQuestion("")}
        >
          <ResponsiveDialogContent>
            <ResponsiveDialogHeader title={t("ask")} />
            <ResponsiveDialogBody>
              <p className="text-muted-foreground">{t("askLead")}</p>
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium">
                  {t("question")} <span className="text-brand">*</span>
                </span>
                <Textarea
                  value={question}
                  maxLength={MAX_QUESTION}
                  onChange={(event) => setQuestion(event.target.value)}
                />
                <span className="text-faint self-end text-xs tabular-nums">
                  {formatNumber(question.length, locale)} /{" "}
                  {formatNumber(MAX_QUESTION, locale)}
                </span>
              </label>
            </ResponsiveDialogBody>
            <ResponsiveDialogFooter note={t("rules")}>
              <Button
                disabled={!question.trim()}
                onClick={() => {
                  setDialogOpen(false);
                  toast.success(t("toast.review"), {
                    description: t("toast.reviewDesc"),
                  });
                }}
              >
                {t("post")}
              </Button>
            </ResponsiveDialogFooter>
          </ResponsiveDialogContent>
        </ResponsiveDialog>
      </Section>

      <Section title={t("empty")}>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="border-border rounded-xl border">
            <EmptyState
              icon={PackageIcon}
              title={t("emptyTitle")}
              description={t("emptyHelp")}
              action={<Button>{t("emptyAction")}</Button>}
            />
          </div>
          <div className="border-border rounded-xl border">
            <EmptyState
              size="sm"
              icon={Search01Icon}
              title={t("noMatchTitle")}
              description={t("noMatchHelp")}
              action={
                <Button variant="secondary" size="sm">
                  {t("clearFilters")}
                </Button>
              }
            />
          </div>
        </div>
      </Section>

      <Section title={t("toasts")}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
          {scenarios.map(({ key, play }) => (
            <Button key={key} variant="secondary" onClick={play}>
              {t(`scenario.${key}`)}
            </Button>
          ))}
        </div>
      </Section>
    </main>
  );
}
