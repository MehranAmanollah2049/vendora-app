"use client";

import { InformationCircleIcon } from "@hugeicons/core-free-icons";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { FieldError } from "~/components/field-error";
import { ColorPhoto } from "~/components/image-upload";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { useT } from "~/i18n/use-t";
import { ApiError } from "~/lib/api-client";
import { cn } from "~/lib/utils";
import { useErrorText } from "~/modules/auth/use-error-text";
import { uploadProductPhoto, useAddVariant } from "~/modules/seller/queries";
import type { SellAxis, SellProduct } from "~/modules/seller/types";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Input } from "~/ui/input";
import { TOAST_MS } from "~/ui/sonner";

import { usePhotoErrorText } from "./new-product-steps";

const HEX = /^#[0-9A-F]{6}$/i;
const same = (a: string, b: string) =>
  a.localeCompare(b, "en", { sensitivity: "accent" }) === 0;

/**
 * "Add a color" (PRD §12.7, §4.2): chips of the colors Vendora already has
 * (minus the product's, on a color-only product), or a new one (name, color
 * picker and hex) that an admin checks before buyers see it. On a product
 * with more axes ("Add a variant") it picks one option of each too. A color
 * no variant has yet asks for its photo (PRD §4.1.1).
 */
export function AddVariantDialog({
  product,
  open,
  onOpenChange,
  colorsOnly,
  onAdded,
}: {
  product: SellProduct;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  colorsOnly: boolean;
  onAdded: (variantId: string) => void;
}) {
  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialogContent>
        {/* Mounted while open, so each opening starts empty. */}
        {open && (
          <Body
            product={product}
            colorsOnly={colorsOnly}
            onDone={(id) => {
              onAdded(id);
              onOpenChange(false);
            }}
          />
        )}
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

function Body({
  product,
  colorsOnly,
  onDone,
}: {
  product: SellProduct;
  colorsOnly: boolean;
  onDone: (variantId: string) => void;
}) {
  const t = useT("seller.sell.add");
  const errorText = useErrorText();
  const add = useAddVariant(product.id);
  const [attrs, setAttrs] = useState<Record<string, string>>({});
  const [name, setName] = useState("");
  const [hex, setHex] = useState("");
  const [tried, setTried] = useState(false);
  const [serverName, setServerName] = useState<string>();
  const [photo, setPhoto] = useState<string | null>(null);
  const [photoAsked, setPhotoAsked] = useState(false);
  const photoError = usePhotoErrorText();

  const colorAxis = product.axes.find((a) => a.type === "color");
  const used = new Set(
    product.variants.map((v) => v.attrs[colorAxis?.key ?? ""]),
  );
  const known = (colorAxis?.options ?? []).filter(
    (o) => !colorsOnly || !used.has(o.value),
  );
  const clean = name.trim().replace(/\s+/g, " ");
  const isNew = !!colorAxis && !attrs[colorAxis.key] && clean !== "";
  const match = [...(colorAxis?.options ?? [])].find((o) =>
    same(o.label, clean),
  );

  const nameError = !isNew
    ? undefined
    : clean.length < 2
      ? t("nameLength")
      : match && used.has(match.value)
        ? t("nameOnProduct", { name: match.label })
        : match
          ? t("nameKnown", { name: match.label })
          : serverName;
  const hexError = isNew && !HEX.test(hex.trim()) ? t("badHex") : undefined;
  const chosen = colorAxis?.options.find(
    (o) => o.value === attrs[colorAxis.key],
  );
  // The server asks for one too when an older variant of the color has none.
  const needsPhoto =
    isNew || photoAsked || (!!chosen && !used.has(chosen.value));
  const photoMissing = needsPhoto && !photo ? t("addPhoto") : undefined;
  const missing = product.axes.some(
    (a) => !attrs[a.key] && !(a === colorAxis && isNew),
  );
  const exists =
    !isNew &&
    !missing &&
    product.variants.some((v) =>
      product.axes.every((a) => v.attrs[a.key] === attrs[a.key]),
    );
  const problem = missing
    ? colorAxis && product.axes.length === 1
      ? t("pickColor")
      : t("pickEach")
    : exists
      ? t("exists")
      : undefined;

  const pick = (axis: SellAxis, value: string) => {
    setAttrs((all) => ({
      ...all,
      [axis.key]: all[axis.key] === value ? "" : value,
    }));
    if (axis === colorAxis) {
      setName("");
      setHex("");
    }
  };

  const send = (e: FormEvent) => {
    e.preventDefault();
    if (add.isPending) return;
    if (problem || nameError || hexError || photoMissing) {
      setTried(true);
      return;
    }
    const picked = Object.fromEntries(
      Object.entries(attrs).filter(([, v]) => v),
    );
    add.mutate(
      {
        attrs: picked,
        ...(isNew && { color: { name: clean, hex: hex.trim().toUpperCase() } }),
        ...(needsPhoto && photo && { image: photo }),
      },
      {
        onSuccess: ({ id }) => {
          const color = isNew
            ? clean
            : colorAxis?.options.find((o) => o.value === attrs[colorAxis.key])
                ?.label;
          toast.success(t("added", { name: color ?? t("variant") }));
          onDone(id);
        },
        onError: (error) => {
          const field =
            error instanceof ApiError && error.fieldErrors["color.name"];
          if (field) {
            setServerName(t("nameTaken"));
            setTried(true);
          } else if (error instanceof ApiError && error.fieldErrors.image) {
            setPhotoAsked(true);
            setTried(true);
          } else {
            toast.error(
              error instanceof ApiError && error.status === 409
                ? t("exists")
                : errorText(error),
              { duration: TOAST_MS.error },
            );
          }
        },
      },
    );
  };

  return (
    <form onSubmit={send} className="contents">
      <ResponsiveDialogHeader
        title={colorsOnly ? t("titleColor") : t("titleVariant")}
      />
      <ResponsiveDialogBody className="gap-5">
        {product.axes.map((axis) => {
          const options = axis === colorAxis ? known : axis.options;
          if (options.length === 0) return null;
          return (
            <div key={axis.key} className="flex flex-col gap-2">
              <span className="text-sm font-semibold">
                {axis === colorAxis ? t("onVendora") : axis.name}
              </span>
              <div
                role="group"
                aria-label={axis === colorAxis ? t("onVendora") : axis.name}
                className="flex flex-wrap gap-2"
              >
                {options.map((o) => (
                  <Button
                    key={o.value}
                    type="button"
                    variant="option"
                    size="sm"
                    aria-pressed={attrs[axis.key] === o.value}
                    onClick={() => pick(axis, o.value)}
                    className="h-[34px] gap-2 rounded-full px-3"
                  >
                    {o.hex && (
                      <span
                        aria-hidden
                        className="size-3.5 shrink-0 rounded-full shadow-[inset_0_0_0_1px_rgb(15_16_18/.12)]"
                        style={{ background: o.hex }}
                      />
                    )}
                    {o.label}
                  </Button>
                ))}
              </div>
            </div>
          );
        })}

        {colorAxis && (
          <>
            <div className="text-faint before:bg-border after:bg-border flex items-center gap-3 text-[13px] before:h-px before:flex-1 after:h-px after:flex-1">
              {t("orNew")}
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex min-w-0 flex-col gap-1.5">
                <label
                  htmlFor="new-color-name"
                  className="text-sm font-semibold"
                >
                  {t("name")}
                </label>
                <Input
                  id="new-color-name"
                  value={name}
                  maxLength={24}
                  autoComplete="off"
                  placeholder={t("namePlaceholder")}
                  aria-invalid={tried && !!nameError}
                  aria-describedby="new-color-name-error"
                  onChange={(e) => {
                    setName(e.target.value);
                    setServerName(undefined);
                    setAttrs((all) => ({ ...all, [colorAxis.key]: "" }));
                  }}
                />
                <FieldError
                  id="new-color-name-error"
                  message={tried ? nameError : undefined}
                />
              </div>
              <div className="flex min-w-0 flex-col gap-1.5">
                <label
                  htmlFor="new-color-hex"
                  className="text-sm font-semibold"
                >
                  {t("color")}
                </label>
                <span className="flex gap-2">
                  <input
                    type="color"
                    value={
                      HEX.test(hex.trim())
                        ? hex.trim().toLowerCase()
                        : "#ffffff"
                    }
                    aria-label={t("pick")}
                    onChange={(e) => {
                      setHex(e.target.value.toUpperCase());
                      setAttrs((all) => ({ ...all, [colorAxis.key]: "" }));
                    }}
                    className="border-border size-11 shrink-0 cursor-pointer rounded-lg border bg-transparent p-1"
                  />
                  <Input
                    id="new-color-hex"
                    value={hex}
                    maxLength={7}
                    spellCheck={false}
                    autoComplete="off"
                    dir="ltr"
                    placeholder="#2E6B4F"
                    aria-invalid={tried && !!hexError}
                    aria-describedby="new-color-hex-error"
                    onChange={(e) => {
                      const v = e.target.value.trim();
                      setHex(v && !v.startsWith("#") ? `#${v}` : v);
                      setAttrs((all) => ({ ...all, [colorAxis.key]: "" }));
                    }}
                  />
                </span>
                <FieldError
                  id="new-color-hex-error"
                  message={tried ? hexError : undefined}
                />
              </div>
            </div>
            <p className="text-muted-foreground flex items-start gap-2 text-[13px] leading-5">
              <Icon
                icon={InformationCircleIcon}
                size={15}
                className="text-faint mt-0.5 shrink-0"
              />
              {t("adminChecks")}
            </p>
          </>
        )}
        {needsPhoto && (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold">{t("photo")}</span>
            <ColorPhoto
              name={isNew ? clean : (chosen?.label ?? "")}
              hex={
                isNew
                  ? HEX.test(hex.trim())
                    ? hex.trim()
                    : null
                  : (chosen?.hex ?? null)
              }
              value={photo}
              invalid={tried}
              onChange={setPhoto}
              upload={uploadProductPhoto}
              errorOf={photoError}
            />
            <FieldError
              id="add-variant-photo-error"
              message={tried ? photoMissing : undefined}
            />
          </div>
        )}
        <FieldError
          id="add-variant-error"
          message={tried && !nameError && !hexError ? problem : undefined}
        />
      </ResponsiveDialogBody>
      <ResponsiveDialogFooter>
        <Button
          type="submit"
          size="lg"
          loading={add.isPending}
          className={cn(add.isPending && "pointer-events-none")}
        >
          {colorsOnly ? t("okColor") : t("okVariant")}
        </Button>
      </ResponsiveDialogFooter>
    </form>
  );
}
