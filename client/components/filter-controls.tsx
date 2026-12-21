"use client";

import { Checkbox } from "@base-ui/react/checkbox";
import { DirectionProvider } from "@base-ui/react/direction-provider";
import { Radio } from "@base-ui/react/radio";
import { Slider } from "@base-ui/react/slider";
import { Switch } from "@base-ui/react/switch";
import {
  ArrowDown01Icon,
  ArrowRight02Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useLocale } from "next-intl";
import {
  createContext,
  useContext,
  useId,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";

import { dirOf, type Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { Icon, type IconSvgElement } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Tooltip, TooltipContent, TooltipTrigger } from "~/ui/tooltip";

import { AnimatedNumber } from "./animated-number";
import { Collapse } from "./collapse";

// The parts of a filter panel (PRD §4.17, board `Products`): the same markup
// in the desktop sidebar and on phones, where rows are 44px tall.

const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Grey pill with how many values are active; it pops in and out. */
export function CountPill({ count }: { count: number }) {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence initial={false}>
      {count > 0 && (
        <motion.span
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          exit={{ scale: 0 }}
          transition={{ duration: reduce ? 0 : 0.2 }}
          className="bg-border text-foreground pill-center h-[18px] min-w-[18px] rounded-full px-[5px] text-[11px] font-bold"
        >
          <AnimatedNumber value={count} />
        </motion.span>
      )}
    </AnimatePresence>
  );
}

/** One filter: a heading that opens and closes it. */
export function FilterSection({
  icon,
  title,
  count,
  open,
  onToggle,
  children,
}: {
  icon: IconSvgElement;
  title: string;
  /** Active values. */
  count: number;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="border-border border-b">
      <h3 className="font-sans">
        <button
          id={id}
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className={cn(
            "relative flex h-12 w-full items-center gap-2.5 rounded-lg text-start text-[15px] font-semibold md:text-sm",
            FOCUS,
          )}
        >
          <Icon icon={icon} size={18} className="text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate">{title}</span>
          <CountPill count={count} />
          <Icon
            icon={ArrowDown01Icon}
            size={16}
            className={cn(
              "text-faint transition-transform duration-300 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none",
              open && "rotate-180",
            )}
          />
        </button>
      </h3>
      {/* Wider than the column, so a row's hover and focus aren't clipped. */}
      <div className="-mx-2">
        <Collapse show={open}>
          <div className="px-2 pt-1 pb-4">{children}</div>
        </Collapse>
      </div>
    </section>
  );
}

/** Why an option is off, for the panel around it. */
export const Unavailable = createContext("");

/** Says why an option can't be chosen (PRD §14.5). Only then: a tooltip on
 * every row of the panel is slow to draw. */
function Reason({ off, children }: { off: boolean; children: ReactElement }) {
  const reason = useContext(Unavailable);
  if (!off) return children;
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent>{reason}</TooltipContent>
    </Tooltip>
  );
}

const ROW = cn(
  "group/row relative -mx-2 flex min-h-11 w-[calc(100%+16px)] items-center gap-2.5 rounded-lg px-2 text-start text-sm transition-colors duration-200 md:min-h-9",
  FOCUS,
);
const rowState = (off: boolean) =>
  off ? "cursor-default! text-faint" : "hover:bg-muted";
const BOX =
  "border-faint/50 bg-background text-brand-foreground group-hover/row:group-not-data-checked/row:border-faint group-data-checked/row:border-brand group-data-checked/row:bg-brand grid size-5 shrink-0 place-items-center border-[1.5px] transition-[background-color,border-color,box-shadow] duration-200 group-data-checked/row:shadow-[0_3px_8px_-2px_rgb(214_31_58/0.45)] motion-reduce:transition-none";

/** The square of a checkbox row (`group/row`, `data-checked`): its tick
 * draws itself. */
export function CheckBox({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn(BOX, "rounded-sm", className)}>
      <Icon
        icon={Tick02Icon}
        size={14}
        className="[&_path]:stroke-3 [&_path]:transition-[stroke-dashoffset] [&_path]:duration-300 [&_path]:ease-[cubic-bezier(.65,0,.35,1)] [&_path]:[stroke-dasharray:22] [&_path]:[stroke-dashoffset:22] group-data-checked/row:[&_path]:[stroke-dashoffset:0] motion-reduce:[&_path]:transition-none"
      />
    </span>
  );
}

/** Nothing would be left: off, unless it is what's on now. */
const isOff = (count: number, on: boolean) => count === 0 && !on;

export function CheckRow({
  label,
  badge,
  count,
  checked,
  onChange,
}: {
  label: string;
  badge?: string;
  /** None: never off (a list to save to, PRD §4.6). */
  count?: number;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const off = count !== undefined && isOff(count, checked);
  return (
    <Reason off={off}>
      <Checkbox.Root
        checked={checked}
        aria-disabled={off || undefined}
        onCheckedChange={(next) => !off && onChange(next)}
        nativeButton
        render={<button type="button" />}
        className={cn(ROW, rowState(off))}
      >
        {!off && <Ripple />}
        <CheckBox className={cn(off && "bg-muted border-border")} />
        <span className="min-w-0 truncate">{label}</span>
        {badge && (
          <span className="bg-brand-soft text-link pill-center h-[18px] shrink-0 rounded-full px-1.5 text-[11px] font-semibold">
            {badge}
          </span>
        )}
        {count !== undefined && <RowCount value={count} />}
      </Checkbox.Root>
    </Reason>
  );
}

/** "1,204" at the end of a row. */
export function RowCount({
  value,
  className,
}: {
  value: number;
  className?: string;
}) {
  return (
    <span className={cn("text-faint ms-auto shrink-0 text-xs", className)}>
      <AnimatedNumber value={value} />
    </span>
  );
}

/** Inside a Base UI `RadioGroup`. */
export function RadioRow({
  value,
  checked,
  count,
  label,
  children,
}: {
  value: string;
  checked: boolean;
  count: number;
  label: string;
  children: ReactNode;
}) {
  const off = isOff(count, checked);
  return (
    <Reason off={off}>
      <Radio.Root
        value={value}
        aria-label={label}
        aria-disabled={off || undefined}
        nativeButton
        render={<button type="button" />}
        className={cn(ROW, rowState(off))}
      >
        {!off && <Ripple />}
        <span
          aria-hidden
          className={cn(BOX, "rounded-full", off && "bg-muted border-border")}
        >
          <span className="bg-background size-2 scale-0 rounded-full transition-transform duration-300 ease-[cubic-bezier(.34,1.56,.64,1)] group-data-checked/row:scale-100 motion-reduce:transition-none" />
        </span>
        {children}
      </Radio.Root>
    </Reason>
  );
}

/** The switch itself, inside a `Switch.Root` that is a `group/row`. */
export const SwitchTrack = ({ className }: { className?: string }) => (
  <span
    aria-hidden
    className={cn(
      "bg-faint/40 group-data-checked/row:bg-brand flex h-[22px] w-[38px] shrink-0 rounded-full p-0.5 transition-colors duration-200",
      className,
    )}
  >
    <span className="bg-background size-[18px] rounded-full shadow-sm transition-transform duration-200 ease-[cubic-bezier(.2,.8,.2,1)] group-data-checked/row:translate-x-4 motion-reduce:transition-none rtl:group-data-checked/row:-translate-x-4" />
  </span>
);

export function SwitchRow({
  label,
  count,
  checked,
  onChange,
}: {
  label: string;
  count: number;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const off = isOff(count, checked);
  return (
    <Reason off={off}>
      <Switch.Root
        checked={checked}
        aria-disabled={off || undefined}
        onCheckedChange={(next) => !off && onChange(next)}
        nativeButton
        render={<button type="button" />}
        className={cn(ROW, "justify-between", rowState(off))}
      >
        {!off && <Ripple />}
        <span className="min-w-0 truncate">{label}</span>
        <SwitchTrack className={off ? "bg-border" : undefined} />
      </Switch.Root>
    </Reason>
  );
}

/** "256 GB", or a color with its dot. */
export function OptionChip({
  label,
  hex,
  count,
  on,
  onChange,
}: {
  label: string;
  hex: string | null;
  count: number;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  const off = isOff(count, on);
  return (
    <Reason off={off}>
      <button
        type="button"
        aria-pressed={on}
        aria-disabled={off || undefined}
        onClick={() => !off && onChange(!on)}
        className={cn(
          "border-border bg-background relative inline-flex items-center justify-center border text-[13px] leading-none transition-[background-color,border-color,color,box-shadow] duration-200",
          FOCUS,
          hex
            ? "h-[38px] gap-[7px] rounded-full ps-1.5 pe-3 md:h-[34px]"
            : "h-10 min-w-13 rounded-lg px-3 font-medium md:h-9 md:min-w-12",
          off
            ? "bg-muted border-muted text-faint cursor-not-allowed! line-through"
            : on
              ? hex
                ? "border-brand shadow-[inset_0_0_0_1px_var(--color-brand)]"
                : "border-brand bg-brand-soft text-link"
              : "hover:border-faint/60",
        )}
      >
        {!off && <Ripple />}
        {hex && (
          <span
            aria-hidden
            className={cn(
              "size-[22px] rounded-full shadow-[inset_0_0_0_1px_rgb(15_16_18/0.12)]",
              off && "opacity-40",
            )}
            style={{ backgroundColor: hex }}
          />
        )}
        {label}
      </button>
    </Reason>
  );
}

type Range = { from: number | null; to: number | null };

/** From and To, with a range bar if `step` is given. A side at its bound is
 * no limit (`null`). Nothing is sent while typing or dragging. */
export function RangeFields({
  label,
  icon,
  unit,
  min,
  max,
  from,
  to,
  step,
  format,
  parse,
  onChange,
}: Range & {
  label: string;
  icon: IconSvgElement;
  unit?: string;
  min: number;
  max: number;
  step?: number;
  format: (value: number) => string;
  /** `null` for text that is no number. */
  parse: (text: string) => number | null;
  onChange: (range: Range) => void;
}) {
  const t = useT("filters");
  const dir = dirOf(useLocale() as Locale);
  const [drag, setDrag] = useState<readonly number[] | null>(null);
  const within = (value: number) => Math.min(max, Math.max(min, value));
  const low = drag?.[0] ?? from ?? min;
  const high = drag?.[1] ?? to ?? max;

  const commit = (a: number | null, b: number | null) => {
    // Typed the wrong way round.
    if (a !== null && b !== null && a > b) [a, b] = [b, a];
    const next = {
      from: a !== null && a > min ? a : null,
      to: b !== null && b < max ? b : null,
    };
    if (next.from !== from || next.to !== to) onChange(next);
  };

  return (
    <div className="flex flex-col gap-3.5">
      {step !== undefined && max > min && (
        <DirectionProvider direction={dir}>
          <Slider.Root
            value={[within(low), within(high)]}
            min={min}
            max={max}
            step={step}
            onValueChange={(value) => setDrag(value)}
            onValueCommitted={(value) => {
              setDrag(null);
              commit(value[0]!, value[1]!);
            }}
            // A sheet would follow the finger.
            data-base-ui-swipe-ignore
            className="px-2.5"
          >
            <Slider.Control className="flex h-6 touch-none items-center">
              <Slider.Track className="bg-border h-1 w-full rounded-full">
                <Slider.Indicator className="bg-brand rounded-full" />
                {[t("from"), t("to")].map((end, index) => (
                  <Slider.Thumb
                    key={end}
                    index={index}
                    getAriaLabel={() => `${label}: ${end}`}
                    getAriaValueText={(_, value) => format(value)}
                    className="border-brand bg-background has-focus-visible:ring-ring size-5 rounded-full border-2 shadow-[0_1px_3px_rgb(15_16_18/0.15)] outline-none before:absolute before:-inset-3 has-focus-visible:ring-2"
                  />
                ))}
              </Slider.Track>
            </Slider.Control>
          </Slider.Root>
        </DirectionProvider>
      )}
      <div className="flex items-center gap-1.5">
        <NumberField
          name={t("from")}
          label={label}
          icon={icon}
          unit={unit}
          text={format(low)}
          onCommit={(text) => commit(text ? (parse(text) ?? from) : null, to)}
        />
        <Icon
          icon={ArrowRight02Icon}
          size={16}
          flip
          className="text-faint/70"
        />
        <NumberField
          name={t("to")}
          label={label}
          icon={icon}
          unit={unit}
          text={format(high)}
          onCommit={(text) => commit(from, text ? (parse(text) ?? to) : null)}
        />
      </div>
    </div>
  );
}

function NumberField({
  name,
  label,
  icon,
  unit,
  text,
  onCommit,
}: {
  name: string;
  label: string;
  icon: IconSvgElement;
  unit?: string;
  text: string;
  onCommit: (text: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <label className="group/field border-border bg-background hover:border-faint/60 focus-within:border-brand! flex h-13 min-w-0 flex-1 cursor-text items-center gap-2 rounded-xl border ps-2 pe-2.5 transition-[border-color,box-shadow] duration-200 focus-within:shadow-[0_0_0_3px_rgb(214_31_58/0.12)]">
      <span className="bg-muted text-muted-foreground group-focus-within/field:bg-brand-soft group-focus-within/field:text-brand grid size-7 shrink-0 place-items-center rounded-md transition-colors duration-200">
        <Icon icon={icon} size={16} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-faint text-xs leading-[13px] md:text-[11px]">
          {name}
        </span>
        <input
          inputMode="decimal"
          autoComplete="off"
          aria-label={[label, name, unit].filter(Boolean).join(" ")}
          value={draft ?? text}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={() => {
            if (draft !== null && draft !== text) onCommit(draft.trim());
            setDraft(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
          className="font-price w-full min-w-0 bg-transparent text-base leading-[18px] font-bold outline-none md:text-sm md:leading-[18px]"
        />
      </span>
      {unit && <span className="text-faint shrink-0 text-xs">{unit}</span>}
    </label>
  );
}
