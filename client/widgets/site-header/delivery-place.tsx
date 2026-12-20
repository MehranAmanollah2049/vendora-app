"use client";

import {
  AlertCircleIcon,
  Add01Icon,
  ArrowRight01Icon,
  Briefcase01Icon,
  Home01Icon,
  Location01Icon,
  Search01Icon,
} from "@hugeicons/core-free-icons";
import { motion, useReducedMotion } from "motion/react";
import { useId, useState, type ReactNode } from "react";

import { EmptyState } from "~/components/empty-state";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { StatusBadge } from "~/components/status-badge";
import { Swap } from "~/components/swap";
import { useHydrated } from "~/hooks/use-hydrated";
import { Link, usePathname } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { choosePlace, useChosenPlace } from "~/modules/addresses/chosen-place";
import { matchCities } from "~/modules/addresses/match-cities";
import { useAddresses, useCities } from "~/modules/addresses/queries";
import type { Address, City } from "~/modules/addresses/types";
import { ByViewer } from "~/modules/auth/components/by-viewer";
import { withReturnTo } from "~/modules/auth/return-to";
import { Button, buttonVariants } from "~/ui/button";
import { Icon, type IconSvgElement } from "~/ui/icon";
import { Input } from "~/ui/input";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import {
  useVoiceField,
  VoiceButton,
  VoiceStatus,
} from "~/widgets/search/voice";

type Props = {
  /** The header's "Deliver to Erbil", or the phone bar's bare pin. */
  as: "label" | "icon";
  className?: string;
};

/** Where to deliver (PRD §12.1, boards `HeaderAddress`, `HeaderAddressGuest`
 * and their `MobileHome…`): guests pick a city, signed-in people one of their
 * addresses. A dialog on desktop, a bottom sheet on phones. */
export function DeliveryPlace(props: Props) {
  return (
    <ByViewer
      className={cn("shrink-0", props.as === "label" && "ms-auto")}
      guest={<GuestPlace {...props} />}
      member={() => <MemberPlace {...props} />}
    />
  );
}

function GuestPlace(props: Props) {
  const t = useT("delivery");
  const pathname = usePathname();
  const cities = useCities();
  const id = useChosenPlace("deliver_city");
  const chosen = cities.data?.find((city) => city.id === id);
  return (
    <PlacePicker
      {...props}
      pill
      unknown={id === null}
      waiting={Boolean(id) && cities.isPending}
      city={chosen?.name}
      note={t("cityNote")}
      query={cities}
      skeletons={CITIES_SHOWN}
      list={(close) => (
        <CityList cities={cities.data!} chosen={chosen} onDone={close} />
      )}
      footer={(close) => (
        <Link
          href={withReturnTo("/login", pathname)}
          onClick={close}
          className="group text-link hover:text-link-hover focus-visible:ring-ring flex h-11 items-center justify-center gap-1 rounded-lg text-sm font-semibold transition-colors duration-200 outline-none focus-visible:ring-2"
        >
          {t("signIn")}
          <Icon
            icon={ArrowRight01Icon}
            size={16}
            flip
            className="transition-transform duration-300 group-hover:translate-x-[3px] rtl:group-hover:-translate-x-[3px]"
          />
        </Link>
      )}
    />
  );
}

function MemberPlace(props: Props) {
  const t = useT("delivery");
  const addresses = useAddresses();
  const id = useChosenPlace("deliver_address");
  // The default comes first; it also stands in for a deleted choice.
  const chosen =
    addresses.data?.find((address) => address.id === id) ?? addresses.data?.[0];
  return (
    <PlacePicker
      {...props}
      waiting={addresses.isPending}
      city={chosen?.city}
      note={addresses.data?.length ? t("addressNote") : undefined}
      query={addresses}
      skeletons={3}
      list={(close) => (
        <AddressList
          addresses={addresses.data!}
          chosen={chosen}
          onDone={close}
        />
      )}
      footer={(close) => (
        <Link
          href="/account/addresses"
          onClick={close}
          className={cn(buttonVariants({ variant: "secondary" }), "w-full")}
        >
          <Ripple />
          <Icon icon={Add01Icon} size={18} />
          {t("add")}
        </Link>
      )}
    />
  );
}

/** The button and its dialog. */
function PlacePicker({
  as,
  className,
  pill = false,
  unknown = false,
  waiting,
  city,
  note,
  query,
  skeletons,
  list,
  footer,
}: Props & {
  /** Draws "Choose address" as the orange pill. */
  pill?: boolean;
  /** Static HTML and hydration: CSS hides "Choose address" when the cookie
   * holds a city (globals.css). */
  unknown?: boolean;
  /** There is a place, but its name hasn't arrived. */
  waiting: boolean;
  city: string | undefined;
  note: string | undefined;
  query: {
    isSuccess: boolean;
    isError: boolean;
    isFetching: boolean;
    refetch: () => unknown;
  };
  skeletons: number;
  list: (close: () => void) => ReactNode;
  footer: (close: () => void) => ReactNode;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const hydrated = useHydrated();
  const choose = !city && !waiting;
  const title = t("delivery.title");

  return (
    <>
      {as === "icon" ? (
        <Button
          variant="icon"
          disabled={!hydrated}
          aria-label={choose ? t("shell.chooseAddress") : label(title, city)}
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
          className={className}
        >
          <Icon icon={Location01Icon} />
        </Button>
      ) : (
        <button
          type="button"
          disabled={!hydrated}
          aria-haspopup="dialog"
          data-place-button
          onClick={() => setOpen(true)}
          className={cn(
            "focus-visible:ring-ring relative flex h-8 items-center gap-1.5 rounded-full ps-3 text-[13px] whitespace-nowrap transition-[background-color,color,padding,opacity] duration-300 outline-none before:absolute before:inset-x-0 before:-inset-y-1.5 focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50",
            choose && pill
              ? "bg-place text-place-foreground hover:bg-place-hover pe-3 font-medium"
              : "text-muted-foreground hover:text-foreground pe-0 [&>[data-ripple]]:-end-3",
            className,
          )}
        >
          <Ripple />
          <Icon icon={Location01Icon} size={16} />
          <Swap id={choose ? "choose" : "place"}>
            {choose ? (
              <span data-place-unknown={unknown || undefined}>
                {t("shell.chooseAddress")}
              </span>
            ) : (
              <span className="flex items-center gap-1">
                {title}
                <Swap id={city ?? ""}>
                  <b className="text-foreground font-semibold">{city}</b>
                </Swap>
              </span>
            )}
          </Swap>
        </button>
      )}
      <ResponsiveDialog open={open} onOpenChange={setOpen}>
        <ResponsiveDialogContent>
          <ResponsiveDialogHeader title={title} />
          <ResponsiveDialogBody className="[scrollbar-width:none] gap-3.5">
            {note && (
              <p className="text-muted-foreground text-[13px] leading-normal sm:text-sm">
                {note}
              </p>
            )}
            <Swap
              id={
                query.isSuccess ? "ready" : query.isError ? "error" : "loading"
              }
            >
              {query.isSuccess ? (
                list(close)
              ) : query.isError ? (
                <EmptyState
                  size="sm"
                  icon={AlertCircleIcon}
                  title={t("delivery.loadFailed")}
                  action={
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={query.isFetching}
                      onClick={() => void query.refetch()}
                    >
                      {t("auth.code.retry")}
                    </Button>
                  }
                />
              ) : (
                <div className="flex flex-col gap-2">
                  {Array.from({ length: skeletons }, (_, i) => (
                    <Skeleton key={i} className="h-[62px] rounded-xl" />
                  ))}
                </div>
              )}
            </Swap>
          </ResponsiveDialogBody>
          <ResponsiveDialogFooter>{footer(close)}</ResponsiveDialogFooter>
        </ResponsiveDialogContent>
      </ResponsiveDialog>
    </>
  );
}

const label = (title: string, city = "") => `${title} ${city}`.trim();

/** One place: a radio card. The arrow keys only move the choice; a click, a
 * tap or Enter also closes the dialog. */
function PlaceOption({
  group,
  checked,
  icon,
  title,
  isDefault = false,
  text,
  onPick,
  onDone,
}: {
  group: string;
  checked: boolean;
  icon?: IconSvgElement;
  title: string;
  isDefault?: boolean;
  text: string;
  onPick: () => void;
  onDone: () => void;
}) {
  const t = useT("delivery");
  // Picks by itself: the dialog may be gone before the radio hears the click.
  const finish = () => {
    onPick();
    onDone();
  };
  return (
    <label
      // `detail` is 0 for the click an arrow key makes.
      onClick={(event) => event.detail > 0 && finish()}
      className="group/place border-badge-border hover:border-faint/50 has-checked:border-foreground has-focus-visible:ring-ring relative flex min-h-[62px] cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2 transition-[border-color,box-shadow] duration-200 has-checked:shadow-[0_0_0_1px_var(--color-foreground)] has-focus-visible:ring-2 has-focus-visible:ring-offset-2"
    >
      <input
        type="radio"
        name={group}
        checked={checked}
        onChange={onPick}
        onKeyDown={(event) => event.key === "Enter" && finish()}
        className="sr-only"
      />
      {icon && (
        <span className="bg-muted group-has-checked/place:bg-foreground group-has-checked/place:text-background grid size-10 shrink-0 place-items-center rounded-full transition-colors duration-200">
          <Icon icon={icon} />
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-2 text-sm leading-5 font-semibold sm:text-[15px]">
          <bdi className="truncate">{title}</bdi>
          {isDefault && (
            <StatusBadge
              tone="off"
              size="sm"
              className="[&>span]:text-foreground"
            >
              {t("default")}
            </StatusBadge>
          )}
        </span>
        <span className="text-muted-foreground text-[13px] leading-[18px]">
          <bdi>{text}</bdi>
        </span>
      </span>
      <span
        aria-hidden
        className="border-faint/50 group-has-checked/place:border-foreground size-5 shrink-0 rounded-full border-2 transition-[border-color,border-width] duration-200 group-has-checked/place:border-[6px]"
      />
    </label>
  );
}

function AddressList({
  addresses,
  chosen,
  onDone,
}: {
  addresses: Address[];
  chosen: Address | undefined;
  onDone: () => void;
}) {
  const t = useT("delivery");
  const group = useId();
  if (addresses.length === 0) {
    return (
      <EmptyState
        size="sm"
        icon={Location01Icon}
        title={t("emptyTitle")}
        description={t("emptyText")}
      />
    );
  }
  // The form's own words (PRD §12.5) are translated, anyone else's are not.
  const known: Record<string, { icon: IconSvgElement; name: string }> = {
    Home: { icon: Home01Icon, name: t("home") },
    Work: { icon: Briefcase01Icon, name: t("work") },
  };
  return (
    <div
      role="radiogroup"
      aria-label={t("addresses")}
      className="flex flex-col gap-2"
    >
      {addresses.map(({ id, label, line1, line2, city, isDefault }) => (
        <PlaceOption
          key={id}
          group={group}
          checked={id === chosen?.id}
          icon={known[label]?.icon ?? Location01Icon}
          title={known[label]?.name ?? label}
          isDefault={isDefault}
          text={`${[line1, line2].filter(Boolean).join(", ")} · ${city}`}
          onPick={() => choosePlace("deliver_address", id)}
          onDone={onDone}
        />
      ))}
    </div>
  );
}

/** The list never grows past this, so searching never resizes the dialog. */
const CITIES_SHOWN = 6;

function CityList({
  cities,
  chosen,
  onDone,
}: {
  cities: City[];
  chosen: City | undefined;
  onDone: () => void;
}) {
  const t = useT("delivery");
  const group = useId();
  const reduce = useReducedMotion();
  const [search, setSearch] = useState("");
  const [scope, voice] = useVoiceField({
    // The first guess that is one of them.
    meaning: (guesses) =>
      guesses.find((guess) => matchCities(cities, guess).length > 0) ??
      guesses[0]!,
    onText: setSearch,
    onDone: setSearch,
  });
  // The chosen city is always in sight. Set once: the rows must not move
  // under the arrow keys.
  const [first] = useState(() => {
    const top = cities.slice(0, CITIES_SHOWN);
    return !chosen || top.includes(chosen)
      ? top
      : [chosen, ...top.slice(0, CITIES_SHOWN - 1)];
  });
  const shown = search.trim()
    ? matchCities(cities, search).slice(0, CITIES_SHOWN)
    : first;
  return (
    <div className="flex flex-col gap-3.5">
      <div ref={scope}>
        <div className="relative">
          <Icon
            icon={Search01Icon}
            size={18}
            className="text-faint pointer-events-none absolute start-3 top-1/2 -translate-y-1/2"
          />
          <Input
            type="search"
            autoComplete="off"
            aria-label={t("search")}
            placeholder={t("search")}
            value={search}
            onChange={(event) => {
              voice.stop();
              setSearch(event.target.value);
            }}
            className="ps-10 pe-11 [&::-webkit-search-cancel-button]:hidden"
          />
          <VoiceButton voice={voice} className="absolute end-1 top-0" />
        </div>
        <VoiceStatus state={voice.state} className="px-1" />
      </div>
      {/* 6 rows of 62px and their gaps. */}
      <div className="relative min-h-[412px]">
        <div
          role="radiogroup"
          aria-label={t("cities")}
          className="flex flex-col gap-2"
        >
          {shown.map((city) => (
            <motion.div
              key={city.id}
              layout="position"
              transition={{
                duration: reduce ? 0 : 0.2,
                ease: [0.2, 0.8, 0.2, 1],
              }}
            >
              <PlaceOption
                group={group}
                checked={city.id === chosen?.id}
                title={city.name}
                text={city.country}
                onPick={() => choosePlace("deliver_city", city.id)}
                onDone={onDone}
              />
            </motion.div>
          ))}
        </div>
        <div role="status">
          {shown.length === 0 && (
            <EmptyState
              size="sm"
              icon={Search01Icon}
              title={t("noCityTitle")}
              description={t("noCityText")}
              className="absolute inset-x-0 top-10"
            />
          )}
        </div>
      </div>
    </div>
  );
}
