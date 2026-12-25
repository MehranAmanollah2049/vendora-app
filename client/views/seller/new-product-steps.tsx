"use client";

import {
  Add01Icon,
  Alert02Icon,
  ArrowRight01Icon,
  InformationCircleIcon,
  Search01Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { Switch } from "@base-ui/react/switch";
import { useLocale } from "next-intl";
import Image from "next/image";
import {
  useState,
  type FormEvent,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import { toast } from "sonner";

import { Collapse } from "~/components/collapse";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { OptionChip, SwitchTrack } from "~/components/filter-controls";
import { ColorPhoto, ProductPhotos } from "~/components/image-upload";
import { L10nFields } from "~/components/l10n-field";
import { ResponsiveSelect } from "~/components/responsive-select";
import { Swap } from "~/components/swap";
import { SELLER_NAV } from "~/config/nav";
import { Link } from "~/i18n/navigation";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { ApiError } from "~/lib/api-client";
import { normalizeSearch } from "~/lib/normalize-search";
import { formatNumber } from "~/lib/numbers";
import { cn } from "~/lib/utils";
import { useErrorText } from "~/modules/auth/use-error-text";
import { useCategories } from "~/modules/categories/queries";
import type { Category } from "~/modules/categories/types";
import { translateAll, uploadProductPhoto } from "~/modules/seller/queries";
import type { CategoryForm, ProductHead } from "~/modules/seller/types";
import { buttonVariants, Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Input } from "~/ui/input";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import { TOAST_MS } from "~/ui/sonner";

import {
  colorsOf,
  NEW,
  offerProblems,
  specProblem,
  variantsOf,
  type Draft,
} from "./new-product-draft";
import { TILE } from "./sell-search-view";
import {
  Field,
  MoneyInput,
  SHIPS_IN,
  VariantName,
  WARRANTY,
} from "./sell-product-view";

type Update = (patch: Partial<Draft>) => void;
const GRID = "grid grid-cols-1 gap-4 md:grid-cols-2";
const HEX = /^#[0-9A-F]{6}$/i;
const same = (a: string, b: string) =>
  a.localeCompare(b, "en", { sensitivity: "accent" }) === 0;

/** A grey line of advice under a step. */
function Fine({ children }: { children: ReactNode }) {
  return (
    <p className="text-muted-foreground flex items-start gap-2 text-[13px] leading-5">
      <Icon
        icon={InformationCircleIcon}
        size={15}
        className="text-faint mt-0.5 shrink-0"
      />
      <span>{children}</span>
    </p>
  );
}

function SubHeading({ children }: { children: ReactNode }) {
  return <h3 className="mt-1.5 -mb-1 text-[15px] font-bold">{children}</h3>;
}

// ---------- 1. Category ----------

type Leaf = { slug: string; name: string; path: string };

/** Every leaf with the names above it. */
function leavesOf(tree: Category[], above: string[] = []): Leaf[] {
  return tree.flatMap((c) =>
    c.children.length
      ? leavesOf(c.children, [...above, c.name])
      : [{ slug: c.slug, name: c.name, path: [...above, c.name].join(" › ") }],
  );
}

/** The folders from the top down to the leaf `slug`. */
function trailTo(tree: Category[], slug: string): Category[] | null {
  for (const c of tree) {
    if (c.slug === slug) return [];
    const below = trailTo(c.children, slug);
    if (below) return [c, ...below];
  }
  return null;
}

const RADIO =
  "group/ro border-badge-border has-checked:border-brand has-focus-visible:ring-ring hover:border-faint/50 has-checked:hover:border-brand flex min-h-16 cursor-pointer items-center gap-3 rounded-xl border px-3.5 transition-[border-color,box-shadow] duration-200 has-checked:shadow-[0_0_0_1px_var(--color-brand)] has-focus-visible:ring-2 has-focus-visible:ring-offset-2";

function LeafRadio({
  leaf,
  sub,
  checked,
  onPick,
}: {
  leaf: Leaf;
  sub?: string;
  checked: boolean;
  onPick: () => void;
}) {
  return (
    <label className={RADIO}>
      <input
        type="radio"
        name="wizard-category"
        checked={checked}
        onChange={onPick}
        className="sr-only"
      />
      <span
        aria-hidden
        className="border-faint/50 group-has-checked/ro:border-brand size-5 shrink-0 rounded-full border-2 transition-[border-color,border-width] duration-200 group-has-checked/ro:border-[6px]"
      />
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-sm font-semibold">{leaf.name}</span>
        {sub && (
          <span className="text-muted-foreground truncate text-[13px]">
            {sub}
          </span>
        )}
      </span>
    </label>
  );
}

/** The whole admin tree (PRD §12.7): search, a path, folders and leaf
 * radios. Sellers never create categories. */
export function CategoryStep({
  value,
  onPick,
}: {
  value: string | null;
  onPick: (slug: string) => void;
}) {
  const t = useT("seller.new.category");
  const { data: tree } = useCategories();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string[] | null>(null);
  const leaves = tree ? leavesOf(tree) : [];
  const picked = leaves.find((l) => l.slug === value);
  // Opens where the picked one sits.
  const path =
    open ??
    (tree && value ? (trailTo(tree, value) ?? []) : []).map((c) => c.slug);

  let node: Category[] = tree ?? [];
  const crumbs: Category[] = [];
  for (const slug of path) {
    const next = node.find((c) => c.slug === slug);
    if (!next) break;
    crumbs.push(next);
    node = next.children;
  }
  const words = normalizeSearch(q).split(" ").filter(Boolean);
  const searching = words.join("").length >= 2;
  const hits = leaves.filter((l) => {
    const text = normalizeSearch(l.path);
    return words.every((w) => text.includes(w));
  });

  return (
    <>
      <label className="border-input text-faint focus-within:border-foreground flex h-11 items-center gap-2.5 rounded-xl border px-3.5 transition-[border-color] duration-200">
        <Icon icon={Search01Icon} size={18} />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("search")}
          aria-label={t("search")}
          autoComplete="off"
          className="text-foreground placeholder:text-faint min-w-0 flex-1 bg-transparent text-base outline-none md:text-sm"
        />
      </label>
      <Collapse show={!!picked}>
        <p className="flex items-baseline gap-2 text-[13px]">
          <span className="text-muted-foreground">{t("selected")}</span>
          <b className="font-semibold">{picked?.path}</b>
        </p>
      </Collapse>
      <Swap id={!tree ? "loading" : searching ? "search" : path.join("/")}>
        {!tree ? (
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2" aria-hidden>
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-16 rounded-xl" />
            ))}
          </div>
        ) : searching ? (
          hits.length ? (
            <div
              role="radiogroup"
              aria-label={t("matching")}
              className="grid grid-cols-1 gap-2 md:grid-cols-2"
            >
              {hits.map((leaf) => (
                <LeafRadio
                  key={leaf.slug}
                  leaf={leaf}
                  sub={leaf.path}
                  checked={leaf.slug === value}
                  onPick={() => {
                    onPick(leaf.slug);
                    setQ("");
                    setOpen(trailTo(tree, leaf.slug)!.map((c) => c.slug));
                  }}
                />
              ))}
            </div>
          ) : (
            <div className="border-border flex flex-col items-center gap-1 rounded-xl border border-dashed px-4 py-7 text-center">
              <b className="text-sm font-semibold">
                {t("none", { q: q.trim() })}
              </b>
              <span className="text-muted-foreground text-[13px]">
                {t("noneText")}
              </span>
            </div>
          )
        ) : (
          <div className="flex flex-col gap-3">
            <nav
              aria-label={t("path")}
              className="flex flex-wrap items-center gap-0.5"
            >
              {[null, ...crumbs].map((c, i) => {
                const last = i === crumbs.length;
                return (
                  <span key={c?.slug ?? "all"} className="flex items-center">
                    {i > 0 && (
                      <Icon
                        icon={ArrowRight01Icon}
                        size={14}
                        flip
                        className="text-faint"
                      />
                    )}
                    <button
                      type="button"
                      aria-current={last ? "page" : undefined}
                      disabled={last}
                      onClick={() => setOpen(path.slice(0, i))}
                      className={cn(
                        "h-7 rounded-md px-1.5 text-[13px] font-medium transition-colors duration-200",
                        last
                          ? "text-foreground font-semibold"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                    >
                      {c ? c.name : t("all")}
                    </button>
                  </span>
                );
              })}
            </nav>
            <div
              role="radiogroup"
              aria-label={t("label")}
              className="grid grid-cols-1 gap-2 md:grid-cols-2"
            >
              {node.map((c) =>
                c.children.length ? (
                  <button
                    key={c.slug}
                    type="button"
                    onClick={() => setOpen([...path, c.slug])}
                    className="border-badge-border hover:border-faint/50 focus-visible:ring-ring relative flex min-h-16 items-center gap-3 overflow-hidden rounded-xl border px-3.5 text-start transition-[border-color] duration-200 outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                  >
                    <Ripple />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="text-sm font-semibold">{c.name}</span>
                      <span className="text-muted-foreground truncate text-[13px]">
                        {c.children.map((x) => x.name).join(", ")}
                      </span>
                    </span>
                    <Icon
                      icon={ArrowRight01Icon}
                      size={18}
                      flip
                      className="text-faint shrink-0"
                    />
                  </button>
                ) : (
                  <LeafRadio
                    key={c.slug}
                    leaf={{ slug: c.slug, name: c.name, path: "" }}
                    checked={c.slug === value}
                    onPick={() => onPick(c.slug)}
                  />
                ),
              )}
            </div>
          </div>
        )}
      </Swap>
      <Fine>{t("fine")}</Fine>
    </>
  );
}

// ---------- 2. Details ----------

function FormSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className={GRID} aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex flex-col gap-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-11 rounded-lg" />
        </div>
      ))}
    </div>
  );
}

export function DetailsStep({
  form,
  draft,
  tried,
  update,
}: {
  form: CategoryForm | undefined;
  draft: Draft;
  tried: boolean;
  update: Update;
}) {
  const t = useT("seller.new.details");
  const locale = useLocale() as Locale;
  const titleBad = tried && draft.title.en.trim().length < 3;
  const fmt = (n: number | null) => (n === null ? "" : formatNumber(n, locale));
  return (
    <Swap id={form ? "ready" : "loading"} className="flex flex-col gap-[18px]">
      {!form ? (
        <FormSkeleton />
      ) : (
        <>
          <div className={GRID}>
            <Field
              id="np-title"
              label={t("title")}
              error={titleBad ? t("titleShort") : undefined}
              className="md:col-span-2"
            >
              <Input
                id="np-title"
                value={draft.title.en}
                maxLength={120}
                dir="ltr"
                placeholder={t("titlePlaceholder")}
                aria-invalid={titleBad}
                aria-describedby={titleBad ? "np-title-error" : undefined}
                onChange={(e) =>
                  update({ title: { ...draft.title, en: e.target.value } })
                }
              />
            </Field>
            <Field
              id="np-brand"
              label={t("brand")}
              error={tried && !draft.brand ? t("pickBrand") : undefined}
            >
              <ResponsiveSelect
                label={t("brand")}
                placeholder={t("pickBrand")}
                value={draft.brand}
                onValueChange={(brand) => update({ brand })}
                options={form.brands.map((b) => ({
                  value: b.slug,
                  label: b.name,
                }))}
              />
            </Field>
            <div className="flex min-w-0 flex-col gap-1.5">
              <span className="text-sm font-semibold">{t("category")}</span>
              <span className="bg-muted text-ink-hover flex h-11 items-center truncate rounded-lg px-3.5 text-sm">
                {form.path.join(" › ")}
              </span>
            </div>
          </div>
          {form.specs.length > 0 && (
            <>
              <SubHeading>{t("specs")}</SubHeading>
              <div className={GRID}>
                {form.specs.map((spec) => {
                  const id = `np-spec-${spec.key}`;
                  const value = draft.specs[spec.key];
                  const set = (v: Draft["specs"][string]) =>
                    update({ specs: { ...draft.specs, [spec.key]: v } });
                  const bad = tried ? specProblem(spec, value) : undefined;
                  const error =
                    bad === "required"
                      ? t("required")
                      : bad === "range"
                        ? t("range", {
                            min: fmt(spec.min),
                            max: fmt(spec.max),
                            unit: spec.unit ?? "",
                          })
                        : undefined;
                  return (
                    <Field
                      key={spec.key}
                      id={id}
                      label={spec.name}
                      optional={!spec.required && spec.type !== "boolean"}
                      error={error}
                    >
                      {spec.type === "select" && (
                        <ResponsiveSelect
                          label={spec.name}
                          placeholder={t("choose")}
                          value={(value as string | undefined) ?? null}
                          onValueChange={set}
                          options={spec.options.map((o) => ({
                            value: o.value,
                            label: o.label,
                          }))}
                        />
                      )}
                      {(spec.type === "number" || spec.type === "text") && (
                        <span className="relative flex items-center">
                          <Input
                            id={id}
                            value={(value as string | undefined) ?? ""}
                            inputMode={
                              spec.type === "number" ? "decimal" : undefined
                            }
                            maxLength={200}
                            autoComplete="off"
                            placeholder={
                              spec.type === "number" &&
                              spec.min !== null &&
                              spec.max !== null
                                ? t("between", {
                                    min: fmt(spec.min),
                                    max: fmt(spec.max),
                                  })
                                : undefined
                            }
                            aria-invalid={!!error}
                            aria-describedby={error ? `${id}-error` : undefined}
                            onChange={(e) => set(e.target.value)}
                            className={cn(spec.unit && "pe-16")}
                          />
                          {spec.unit && (
                            <span className="text-faint pointer-events-none absolute end-3.5 text-sm">
                              {spec.unit}
                            </span>
                          )}
                        </span>
                      )}
                      {spec.type === "boolean" && (
                        <Switch.Root
                          id={id}
                          checked={value === true}
                          onCheckedChange={set}
                          nativeButton
                          render={<button type="button" />}
                          className="group/row focus-visible:ring-ring flex h-11 w-fit items-center gap-2.5 rounded-full text-sm font-medium outline-none focus-visible:ring-2"
                        >
                          <SwitchTrack />
                          {value === true ? t("yes") : t("no")}
                        </Switch.Root>
                      )}
                      {spec.type === "multiselect" && (
                        <div
                          role="group"
                          aria-label={spec.name}
                          className="flex flex-wrap gap-2"
                        >
                          {spec.options.map((o) => {
                            const list = (value as string[] | undefined) ?? [];
                            return (
                              <OptionChip
                                key={o.value}
                                label={o.label}
                                hex={null}
                                count={1}
                                on={list.includes(o.value)}
                                onChange={(on) =>
                                  set(
                                    on
                                      ? [...list, o.value]
                                      : list.filter((v) => v !== o.value),
                                  )
                                }
                              />
                            );
                          })}
                        </div>
                      )}
                    </Field>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}
    </Swap>
  );
}

// ---------- 3. Colors / variants ----------

export function VariantsStep({
  form,
  draft,
  update,
}: {
  form: CategoryForm | undefined;
  draft: Draft;
  update: Update;
}) {
  const t = useT("seller.new.variants");
  const [adding, setAdding] = useState(false);
  const toggle = (key: string, value: string, on: boolean) => {
    const list = draft.picks[key] ?? [];
    update({
      picks: {
        ...draft.picks,
        [key]: on ? [...list, value] : list.filter((v) => v !== value),
      },
    });
  };
  if (!form) return <FormSkeleton rows={2} />;
  if (!form.axes.length) return <Fine>{t("none")}</Fine>;
  return (
    <>
      {form.axes.map((axis) => {
        const picked = draft.picks[axis.key] ?? [];
        const isColor = axis.type === "color";
        return (
          <div key={axis.key} className="flex flex-col gap-3">
            <SubHeading>{axis.name}</SubHeading>
            <div
              role="group"
              aria-label={axis.name}
              className="flex flex-wrap gap-2"
            >
              {axis.options.map((o) => (
                <OptionChip
                  key={o.value}
                  label={o.label}
                  hex={isColor ? (o.hex ?? "#C9CCD1") : null}
                  count={1}
                  on={picked.includes(o.value)}
                  onChange={(on) => toggle(axis.key, o.value, on)}
                />
              ))}
              {isColor &&
                draft.newColors.map((c) => (
                  <OptionChip
                    key={c.name}
                    label={c.name}
                    hex={c.hex}
                    count={1}
                    on={picked.includes(NEW + c.name)}
                    onChange={(on) => toggle(axis.key, NEW + c.name, on)}
                  />
                ))}
              {isColor && (
                <Button
                  type="button"
                  variant="secondary"
                  icon={<Icon icon={Add01Icon} size={16} />}
                  onClick={() => setAdding(true)}
                  className="h-[38px] rounded-full ps-3 pe-3.5 text-[13px] md:h-[34px]"
                >
                  {t("newColor")}
                </Button>
              )}
            </div>
            {isColor && (
              <ResponsiveDialog open={adding} onOpenChange={setAdding}>
                <ResponsiveDialogContent>
                  {/* Mounted while open, so each opening starts empty. */}
                  {adding && (
                    <NewColorForm
                      taken={[
                        ...axis.options.map((o) => o.label),
                        ...draft.newColors.map((c) => c.name),
                      ]}
                      onAdd={(color) => {
                        update({
                          newColors: [...draft.newColors, color],
                          picks: {
                            ...draft.picks,
                            [axis.key]: [...picked, NEW + color.name],
                          },
                        });
                        setAdding(false);
                        toast.success(t("added", { name: color.name }));
                      }}
                    />
                  )}
                </ResponsiveDialogContent>
              </ResponsiveDialog>
            )}
            <Fine>{isColor ? t("colorsFine") : t("sizesFine")}</Fine>
          </div>
        );
      })}
    </>
  );
}

/** "New color" (PRD §4.2), as a dialog like "Add a color" on the sell
 * page: a name, a picker and its hex. */
function NewColorForm({
  taken,
  onAdd,
}: {
  taken: string[];
  onAdd: (color: { name: string; hex: string }) => void;
}) {
  const t = useT("seller.new.variants");
  const tc = useT("seller.sell.add");
  const [name, setName] = useState("");
  const [hex, setHex] = useState("");
  const [tried, setTried] = useState(false);
  const clean = name.trim().replace(/\s+/g, " ");
  const nameError =
    clean.length < 2
      ? tc("nameLength")
      : !/[a-z]/i.test(clean)
        ? t("latin")
        : taken.some((n) => same(n, clean))
          ? t("taken", { name: clean })
          : undefined;
  const hexError = HEX.test(hex.trim()) ? undefined : tc("badHex");
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (nameError || hexError) {
      setTried(true);
      return;
    }
    onAdd({ name: clean, hex: hex.trim().toUpperCase() });
  };
  return (
    <form onSubmit={add} className="contents">
      <ResponsiveDialogHeader title={tc("titleColor")} />
      <ResponsiveDialogBody className="gap-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            id="np-color-name"
            label={tc("name")}
            error={tried ? nameError : undefined}
          >
            <Input
              id="np-color-name"
              value={name}
              maxLength={24}
              autoComplete="off"
              dir="ltr"
              placeholder={tc("namePlaceholder")}
              aria-invalid={tried && !!nameError}
              aria-describedby="np-color-name-error"
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <Field
            id="np-color-hex"
            label={tc("color")}
            error={tried ? hexError : undefined}
          >
            <span className="flex gap-2">
              <input
                type="color"
                value={
                  HEX.test(hex.trim()) ? hex.trim().toLowerCase() : "#ffffff"
                }
                aria-label={tc("pick")}
                onChange={(e) => setHex(e.target.value.toUpperCase())}
                className="border-border size-11 shrink-0 cursor-pointer rounded-lg border bg-transparent p-1"
              />
              <Input
                id="np-color-hex"
                value={hex}
                maxLength={7}
                spellCheck={false}
                autoComplete="off"
                dir="ltr"
                placeholder="#2E6B4F"
                aria-invalid={tried && !!hexError}
                aria-describedby="np-color-hex-error"
                onChange={(e) => {
                  const v = e.target.value.trim();
                  setHex(v && !v.startsWith("#") ? `#${v}` : v);
                }}
              />
            </span>
          </Field>
        </div>
        <Fine>{t("reviewedWith")}</Fine>
      </ResponsiveDialogBody>
      <ResponsiveDialogFooter>
        <Button type="submit" size="lg">
          {t("addColor")}
        </Button>
      </ResponsiveDialogFooter>
    </form>
  );
}

// ---------- 4. Photos ----------

export function PhotosStep({
  form,
  colors: given,
  draft,
  tried,
  setDraft,
  update,
}: {
  form: CategoryForm | undefined;
  /** The colors needing a photo; the picked ones by default. */
  colors?: ReturnType<typeof colorsOf>;
  draft: Draft;
  tried: boolean;
  setDraft: Dispatch<SetStateAction<Draft>>;
  update: Update;
}) {
  const t = useT("seller.new.photos");
  const errorOf = usePhotoErrorText();
  const colors = given ?? colorsOf(form, draft);
  return (
    <>
      <ProductPhotos
        label={t("label")}
        value={draft.photos}
        invalid={tried && !draft.photos.length}
        // Several uploads finish one after another.
        onAdd={(url) => setDraft((d) => ({ ...d, photos: [...d.photos, url] }))}
        onChange={(photos) => update({ photos })}
        upload={uploadProductPhoto}
        errorOf={errorOf}
      />
      <Fine>{t("fine")}</Fine>
      {colors.length > 0 && (
        <>
          <SubHeading>{t("colors")}</SubHeading>
          <div className="flex flex-col gap-2.5">
            {colors.map((c) => (
              <ColorPhoto
                key={c.pick}
                name={c.name}
                hex={c.hex}
                value={draft.colorPhotos[c.pick] ?? null}
                invalid={tried}
                onChange={(url) =>
                  setDraft((d) => {
                    const old = d.colorPhotos[c.pick];
                    return {
                      ...d,
                      // A gallery showing the old photo shows the new one.
                      photos: d.photos.map((u) => (u === old ? url : u)),
                      colorPhotos: { ...d.colorPhotos, [c.pick]: url },
                    };
                  })
                }
                upload={uploadProductPhoto}
                errorOf={errorOf}
              />
            ))}
          </div>
          <Fine>{t("colorsFine")}</Fine>
        </>
      )}
    </>
  );
}

/** What to tell about a product photo the server refused. */
export function usePhotoErrorText() {
  const t = useT("seller.new.photos");
  const errorText = useErrorText();
  return (error: unknown) =>
    error instanceof ApiError && error.code === "IMAGE_NOT_TRANSPARENT"
      ? t("notTransparent")
      : error instanceof ApiError && /800/.test(error.fieldErrors.file ?? "")
        ? t("tooSmall")
        : error instanceof ApiError && error.status === 415
          ? t("notImage")
          : errorText(error);
}

// ---------- 5. Description ----------

export function DescriptionStep({
  draft,
  tried,
  setDraft,
}: {
  draft: Draft;
  tried: boolean;
  setDraft: Dispatch<SetStateAction<Draft>>;
}) {
  const t = useT("seller.new.description");
  const locale = useLocale() as Locale;
  const errorText = useErrorText();
  const length = draft.description.en.trim().length;
  return (
    <>
      <L10nFields
        fields={[
          {
            key: "title",
            label: t("title"),
            maxLength: 120,
            enElsewhere: true,
          },
          {
            key: "description",
            label: t("label"),
            multiline: true,
            maxLength: 2000,
            placeholder: t("placeholder"),
            error: tried && length < 20 ? t("short") : undefined,
            hint: t("length", {
              n: formatNumber(length, locale),
              max: formatNumber(2000, locale),
            }),
          },
        ]}
        value={{ title: draft.title, description: draft.description }}
        onChange={(key, l, text) =>
          setDraft((d) => ({
            ...d,
            [key]: { ...d[key as "title" | "description"], [l]: text },
          }))
        }
        onTranslate={async () => {
          try {
            const out = await translateAll({
              title: draft.title.en.trim(),
              description: draft.description.en.trim(),
            });
            setDraft((d) => ({
              ...d,
              title: { ...d.title, ...pick(out, "title") },
              description: { ...d.description, ...pick(out, "description") },
            }));
            return true;
          } catch (error) {
            toast.error(
              error instanceof ApiError &&
                error.code === "TRANSLATION_UNAVAILABLE"
                ? t("busy")
                : errorText(error),
              { duration: TOAST_MS.error },
            );
            return false;
          }
        }}
      />
      <Fine>{t("fine")}</Fine>
    </>
  );
}

const pick = (
  out: Record<"fa" | "ar" | "ckb", Record<string, string>>,
  key: string,
) => ({ fa: out.fa[key], ar: out.ar[key], ckb: out.ckb[key] });

// ---------- 6. Offers ----------

export function OffersStep({
  form,
  draft,
  tried,
  update,
}: {
  form: CategoryForm | undefined;
  draft: Draft;
  tried: boolean;
  update: Update;
}) {
  const t = useT("seller.sell");
  const locale = useLocale() as Locale;
  const variants = variantsOf(form, draft);
  if (!form) return <FormSkeleton rows={2} />;
  return (
    <>
      <ul className="border-border flex flex-col rounded-[14px] border">
        {variants.map((v) => {
          const offer = draft.offers[v.key] ?? { price: "", stock: "" };
          const bad = tried
            ? offerProblems(offer)
            : { price: false, stock: false };
          const set = (patch: Partial<typeof offer>) =>
            update({
              offers: { ...draft.offers, [v.key]: { ...offer, ...patch } },
            });
          const id = `np-offer-${v.key.replace(/[^a-z0-9]+/gi, "-")}`;
          return (
            <li
              key={v.key}
              className="border-muted grid grid-cols-2 items-end gap-x-3.5 gap-y-3 px-4 py-3.5 not-first:border-t md:grid-cols-[160px_minmax(0,1fr)_minmax(0,1fr)]"
            >
              <span className="col-span-2 flex items-center gap-2.5 text-sm font-semibold md:col-span-1 md:h-11">
                {v.hex && (
                  <span
                    aria-hidden
                    className="size-[18px] shrink-0 rounded-full shadow-[inset_0_0_0_1px_rgb(15_16_18/.12)]"
                    style={{ background: v.hex }}
                  />
                )}
                <span className="min-w-0 truncate">
                  <VariantName label={v.label} />
                </span>
              </span>
              <Field
                id={`${id}-price`}
                label={t("price")}
                error={bad.price ? t("enterPrice") : undefined}
              >
                <MoneyInput
                  id={`${id}-price`}
                  value={offer.price}
                  bad={bad.price}
                  onChange={(price) => set({ price })}
                />
              </Field>
              <Field
                id={`${id}-stock`}
                label={t("stock")}
                error={bad.stock ? t("wholeNumber") : undefined}
              >
                <Input
                  id={`${id}-stock`}
                  inputMode="numeric"
                  autoComplete="off"
                  value={offer.stock}
                  placeholder={formatNumber(0, locale)}
                  aria-invalid={bad.stock}
                  aria-describedby={bad.stock ? `${id}-stock-error` : undefined}
                  onChange={(e) => set({ stock: e.target.value })}
                />
              </Field>
            </li>
          );
        })}
      </ul>
      <div className={GRID}>
        <Field id="np-warranty" label={t("warranty")}>
          <ResponsiveSelect
            label={t("warranty")}
            value={draft.warranty}
            onValueChange={(warranty) => update({ warranty })}
            options={WARRANTY.map((months) => ({
              value: String(months),
              label: months ? t("months", { count: months }) : t("noWarranty"),
            }))}
          />
        </Field>
        <Field id="np-ships" label={t("shipsIn")}>
          <ResponsiveSelect
            label={t("shipsIn")}
            value={draft.ships}
            onValueChange={(ships) => update({ ships })}
            options={SHIPS_IN.map((days) => ({
              value: String(days),
              label: t("days", { count: days }),
            }))}
          />
        </Field>
      </div>
    </>
  );
}

// ---------- 7. Review ----------

export function ReviewStep({
  form,
  draft,
  duplicates,
  update,
}: {
  form: CategoryForm | undefined;
  draft: Draft;
  duplicates: ProductHead[] | undefined;
  update: Update;
}) {
  const t = useT("seller.new.review");
  const brand = form?.brands.find((b) => b.slug === draft.brand)?.name;
  const variants = variantsOf(form, draft).length;
  return (
    <>
      <div className="border-border flex items-center gap-3.5 rounded-[14px] border p-3.5">
        <span className={TILE}>
          {draft.photos[0] && (
            // eslint-disable-next-line @next/next/no-img-element -- an upload
            <img
              src={draft.photos[0]}
              alt=""
              className="size-full object-contain p-1"
            />
          )}
        </span>
        <span className="flex min-w-0 flex-col gap-[3px]">
          <span className="line-clamp-2 text-[15px] leading-snug font-semibold">
            {draft.title.en}
          </span>
          <span className="text-muted-foreground truncate text-[13px]">
            {[brand, form?.path.join(" › ")].filter(Boolean).join(" · ")}
          </span>
          <span className="text-muted-foreground truncate text-[13px]">
            {t("counts", { variants, photos: draft.photos.length })}
          </span>
        </span>
      </div>
      <Swap id={!duplicates ? "loading" : duplicates.length ? "found" : "none"}>
        {!duplicates ? (
          <div
            className="bg-muted flex flex-col gap-3 rounded-[14px] p-4"
            aria-hidden
          >
            <Skeleton className="bg-background h-4 w-52" />
            <Skeleton className="bg-background h-16 rounded-xl" />
          </div>
        ) : duplicates.length ? (
          <div className="bg-muted flex flex-col gap-3 rounded-[14px] p-4">
            <div className="flex gap-2.5">
              <Icon icon={Alert02Icon} size={18} className="mt-px shrink-0" />
              <span className="flex flex-col gap-0.5">
                <b className="text-sm font-semibold">
                  {t("found", { count: duplicates.length })}
                </b>
                <span className="text-muted-foreground text-[13px]">
                  {t("foundText")}
                </span>
              </span>
            </div>
            <ul className="flex flex-col gap-2">
              {duplicates.map((d) => (
                <li
                  key={d.id}
                  className="bg-background flex items-center gap-3 rounded-xl px-3 py-2.5 max-md:flex-wrap"
                >
                  <span className={cn(TILE, "size-11")}>
                    {d.image && (
                      <Image
                        src={d.image}
                        alt=""
                        fill
                        sizes="44px"
                        draggable={false}
                        className="object-contain p-1"
                      />
                    )}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-sm font-semibold">
                      {d.title}
                    </span>
                    <span className="text-muted-foreground truncate text-[13px]">
                      {[d.brand, d.category].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <Link
                    href={`${SELLER_NAV.sell.href}/${d.id}`}
                    className={cn(
                      buttonVariants({ variant: "secondary", size: "sm" }),
                      "max-md:w-full",
                    )}
                  >
                    {t("sellInstead")}
                  </Link>
                </li>
              ))}
            </ul>
            <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium">
              <input
                type="checkbox"
                checked={draft.different}
                onChange={(e) => update({ different: e.target.checked })}
                className="accent-foreground size-[18px] shrink-0"
              />
              {t("different")}
            </label>
          </div>
        ) : (
          <p className="bg-muted flex items-center gap-2 rounded-[14px] px-4 py-3.5 text-sm font-semibold">
            <Icon icon={Tick02Icon} size={18} className="text-ok" />
            {t("none")}
          </p>
        )}
      </Swap>
      <Fine>{t("fine")}</Fine>
    </>
  );
}
