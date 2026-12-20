"use client";

import {
  Add01Icon,
  Cancel01Icon,
  HelpCircleIcon,
  ThumbsDownIcon,
  ThumbsUpIcon,
} from "@hugeicons/core-free-icons";
import { useId, useState, type ReactNode } from "react";
import { Controller, useWatch, type UseFormReturn } from "react-hook-form";

import { Collapse } from "~/components/collapse";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Input } from "~/ui/input";
import { Textarea } from "~/ui/textarea";

import {
  BODY_MAX,
  BODY_MIN,
  isPoint,
  MAX_POINTS,
  RATINGS,
  RECOMMENDS,
  TITLE_MAX,
  type ReviewValues,
} from "../schemas";

const RECOMMEND_LOOKS = {
  yes: {
    icon: ThumbsUpIcon,
    on: "aria-pressed:bg-like/10 aria-pressed:text-like aria-pressed:shadow-[inset_0_0_0_1px_var(--color-like)]",
  },
  unsure: {
    icon: HelpCircleIcon,
    on: "aria-pressed:bg-muted aria-pressed:shadow-[inset_0_0_0_1px_var(--color-foreground)]",
  },
  no: {
    icon: ThumbsDownIcon,
    on: "aria-pressed:bg-brand-soft aria-pressed:text-link aria-pressed:shadow-[inset_0_0_0_1px_var(--color-brand)]",
  },
};

/** The fields of "Write a review" (PRD §14.7), for a `ResponsiveDialogBody`. */
export function ReviewFields({ form }: { form: UseFormReturn<ReviewValues> }) {
  const t = useT("reviews");
  const id = useId();
  const { control, register } = form;
  const [title, body] = useWatch({ control, name: ["title", "body"] });
  const short = body.trim().length > 0 && body.trim().length < BODY_MIN;
  return (
    <>
      <Controller
        control={control}
        name="rating"
        render={({ field }) => (
          <RatingField value={field.value} onChange={field.onChange} />
        )}
      />
      <div role="group" aria-labelledby={`${id}-recommend`}>
        <Label id={`${id}-recommend`}>{t("recommend")}</Label>
        <Controller
          control={control}
          name="recommend"
          render={({ field }) => (
            <div className="grid grid-cols-3 gap-2">
              {RECOMMENDS.map((value) => {
                const { icon, on } = RECOMMEND_LOOKS[value];
                const chosen = field.value === value;
                return (
                  <Button
                    key={value}
                    type="button"
                    variant="option"
                    aria-pressed={chosen}
                    onClick={() => field.onChange(chosen ? undefined : value)}
                    className={cn(
                      "gap-1.5 px-1.5 text-[13px] max-md:h-16 max-md:flex-col max-md:text-xs",
                      on,
                    )}
                  >
                    <Icon icon={icon} size={18} />
                    {t(`recommends.${value}`)}
                  </Button>
                );
              })}
            </div>
          )}
        />
      </div>
      <div>
        <Label htmlFor={`${id}-title`} required>
          {t("title")}
        </Label>
        <Input
          id={`${id}-title`}
          placeholder={t("titleHint")}
          maxLength={TITLE_MAX}
          aria-required
          {...register("title")}
        />
        <Count length={title.length} max={TITLE_MAX} />
      </div>
      {(["pros", "cons"] as const).map((kind) => (
        <Controller
          key={kind}
          control={control}
          name={kind}
          render={({ field }) => (
            <PointsField
              kind={kind}
              items={field.value}
              onChange={field.onChange}
            />
          )}
        />
      ))}
      <div>
        <Label htmlFor={`${id}-body`} required>
          {t("body")}
        </Label>
        <Textarea
          id={`${id}-body`}
          placeholder={t("bodyHint")}
          maxLength={BODY_MAX}
          aria-required
          aria-describedby={`${id}-short`}
          {...register("body")}
        />
        <Count length={body.length} max={BODY_MAX}>
          <span id={`${id}-short`}>
            {short && t("bodyShort", { count: BODY_MIN })}
          </span>
        </Count>
      </div>
    </>
  );
}

function Label({
  required = false,
  children,
  ...props
}: {
  id?: string;
  htmlFor?: string;
  required?: boolean;
  children: ReactNode;
}) {
  const Tag = props.htmlFor ? "label" : "span";
  return (
    <Tag {...props} className="mb-2.5 block text-sm font-semibold">
      {children}
      {required && (
        <span aria-hidden className="text-brand ms-0.5">
          *
        </span>
      )}
    </Tag>
  );
}

const Count = ({
  length,
  max,
  children,
}: {
  length: number;
  max: number;
  children?: ReactNode;
}) => {
  const t = useT("reviews");
  return (
    <div className="text-faint flex justify-between gap-2 pt-1.5 text-xs">
      <span>{children}</span>
      <span className="tabular-nums">{t("count", { length, max })}</span>
    </div>
  );
};

/** Five stops on a line. Radio buttons, so the arrow keys move along it. */
function RatingField({
  value,
  onChange,
}: {
  /** 0: none yet. */
  value: number;
  onChange: (rating: number) => void;
}) {
  const t = useT("reviews");
  const id = useId();
  return (
    <div role="radiogroup" aria-labelledby={id} aria-required>
      <Label id={id}>
        {t("rating")}
        <span aria-hidden className="text-brand ms-0.5">
          *
        </span>
        {value > 0 && (
          <span className="text-muted-foreground font-medium">
            {t("chosen", { label: t(`labels.${value}`) })}
          </span>
        )}
      </Label>
      <div className="relative grid grid-cols-5 pt-0.5">
        <span
          aria-hidden
          className="bg-border absolute inset-x-[10%] top-3 h-1 rounded-full"
        >
          <span
            style={{ width: `${(Math.max(value - 1, 0) / 4) * 100}%` }}
            className="bg-brand absolute inset-y-0 start-0 rounded-full transition-[width] duration-300 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none"
          />
        </span>
        {RATINGS.map((n) => (
          <label
            key={n}
            className="group relative flex cursor-pointer flex-col items-center gap-2"
          >
            <input
              type="radio"
              name={id}
              checked={value === n}
              onChange={() => onChange(n)}
              className="peer absolute size-px opacity-0"
            />
            <span
              aria-hidden
              className={cn(
                "peer-focus-visible:outline-ring my-1.5 size-3 rounded-full border-2 transition-[scale,background-color,border-color] duration-300 ease-[cubic-bezier(.34,1.56,.64,1)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 motion-reduce:transition-none",
                n === value
                  ? "border-brand bg-background scale-185 border-[1.5px] shadow-[0_2px_6px_-1px_rgb(214_31_58/0.4)]"
                  : n < value
                    ? "border-brand bg-brand"
                    : "border-badge-border bg-background group-hover:border-faint",
              )}
            />
            <span
              className={cn(
                "text-center text-xs transition-colors duration-200",
                n === value ? "text-foreground font-semibold" : "text-faint",
              )}
            >
              {t(`labels.${n}`)}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}

/** Pros or cons: typed one by one, up to 5. */
function PointsField({
  kind,
  items,
  onChange,
}: {
  kind: "pros" | "cons";
  items: string[];
  onChange: (items: string[]) => void;
}) {
  const t = useT("reviews");
  const id = useId();
  const [draft, setDraft] = useState("");
  const text = draft.trim();
  const full = items.length >= MAX_POINTS;
  const ready = !full && isPoint(text) && !items.includes(text);
  const add = () => {
    if (!ready) return;
    onChange([...items, text]);
    setDraft("");
  };
  return (
    <div>
      <label htmlFor={id} className="mb-2.5 block text-sm font-semibold">
        {t(kind)}
        <span className="text-muted-foreground font-medium">
          {t("upTo", { count: MAX_POINTS })}
        </span>
      </label>
      <div className="relative">
        <Input
          id={id}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            // It would send the form.
            event.preventDefault();
            add();
          }}
          // Typed but never added: it still counts.
          onBlur={add}
          placeholder={t(`${kind}Hint`)}
          maxLength={80}
          disabled={full}
          className="pe-12"
        />
        <Button
          type="button"
          variant="icon"
          disabled={!ready}
          aria-label={t(`${kind}Add`)}
          onClick={add}
          className="absolute end-0 top-0"
        >
          <Icon icon={Add01Icon} size={18} />
        </Button>
      </div>
      <Collapse show={items.length > 0}>
        <ul className="pt-2">
          {items.map((item) => (
            <li
              key={item}
              className="flex min-h-9 items-center gap-2.5 ps-1 text-sm"
            >
              <b
                aria-hidden
                className={cn(
                  "w-3 shrink-0",
                  kind === "pros" ? "text-like" : "text-link",
                )}
              >
                {kind === "pros" ? "+" : "−"}
              </b>
              <span dir="auto" className="min-w-0 flex-1 wrap-break-word">
                {item}
              </span>
              <Button
                type="button"
                variant="icon"
                aria-label={t("remove", { item })}
                onClick={() => onChange(items.filter((x) => x !== item))}
                className="text-faint -my-1"
              >
                <Icon icon={Cancel01Icon} size={16} />
              </Button>
            </li>
          ))}
        </ul>
      </Collapse>
    </div>
  );
}
