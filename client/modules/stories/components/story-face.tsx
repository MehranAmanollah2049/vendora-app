"use client";

import {
  FireIcon,
  SparklesIcon,
  StarIcon,
  Time04Icon,
  ZapIcon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import type { Ref, SyntheticEvent } from "react";

import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatMoney } from "~/lib/money";
import { formatNumber } from "~/lib/numbers";
import { Icon, type IconSvgElement } from "~/ui/icon";

import { markStalled, mediaOf } from "../media";
import "../stories.css";
import type { Story, StoryStyle } from "../types";

/** A video still waiting after this long means the connection can't keep up. */
const STALL_MS = 2500;
/** Media this close to its frame's shape fills it, cropping a sliver, as
 * phones' own stories do; any other shape shows whole (owner, 2027-01-01:
 * a 9:16 video showed bars on a shorter screen). */
const MAX_CROP = 0.2;

/** Fills the frame (`data-fill`, stories.css) when at most `MAX_CROP` of the
 * media would be cut off. Layout sizes, so a turning cube doesn't skew it.
 * shortcut: decided as it loads, not on rotation; follow resizes if phones
 * are turned mid-story. */
export function fitMedia(el: HTMLElement, width: number, height: number) {
  const frame = el.clientWidth / el.clientHeight;
  const media = width / height;
  const crop = 1 - Math.min(frame, media) / Math.max(frame, media);
  el.toggleAttribute("data-fill", crop <= MAX_CROP);
}

const stalls = new WeakMap<HTMLVideoElement, ReturnType<typeof setTimeout>>();

/** Each style's flat tone (dark, so the white controls read on it). */
const TONES: Record<StoryStyle, string[]> = {
  spotlight: ["#16171a", "#1b2230", "#22262e", "#2a2f3a"],
  deal: ["#7a1022"],
  fresh: ["#1c2433"],
  pick: ["#2b2440"],
  few: ["#3a1a20"],
};
const ICONS: Record<StoryStyle, IconSvgElement> = {
  spotlight: ZapIcon,
  deal: FireIcon,
  fresh: SparklesIcon,
  pick: StarIcon,
  few: Time04Icon,
};

export const toneOf = (story: Pick<Story, "id" | "style">) => {
  const tones = TONES[story.style ?? "spotlight"];
  return tones[parseInt(story.id.slice(-4), 16) % tones.length]!;
};

/** What a story shows, under the viewer's controls: the seller's photo or
 * video edge to edge, or a drawn story about its product. */
export function StoryFace({
  story,
  muted = true,
  videoRef,
  onLoading,
}: {
  story: Story;
  muted?: boolean;
  videoRef?: Ref<HTMLVideoElement>;
  /** True while the media loads or a video stalls, false once it shows. */
  onLoading?: (on: boolean) => void;
}) {
  // Asks the element itself, not the event: the viewer reuses one element
  // across stories, so an event from the last story's media can come late.
  const fromVideo = (e: SyntheticEvent<HTMLVideoElement>) => {
    const v = e.currentTarget;
    const waiting =
      !v.error && v.readyState < HTMLMediaElement.HAVE_FUTURE_DATA;
    onLoading?.(waiting);
    clearTimeout(stalls.get(v));
    if (!waiting) return;
    const still = () =>
      v.isConnected && v.readyState < HTMLMediaElement.HAVE_FUTURE_DATA;
    stalls.set(
      v,
      setTimeout(() => still() && markStalled(), STALL_MS),
    );
  };
  const fromImage = (e: SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    const src = img.src;
    fitMedia(img, img.naturalWidth, img.naturalHeight);
    // Shown once decoded and ready to paint, if it is still this photo.
    void img
      .decode()
      .catch(() => undefined)
      .then(() => {
        if (img.src === src && img.complete) onLoading?.(false);
      });
  };
  const failed = () => onLoading?.(false);
  if (!story.style) {
    return (
      <div className="sv-art" style={{ background: "#000" }}>
        {story.kind === "video" ? (
          <video
            ref={videoRef}
            className="sv-media"
            src={mediaOf(story)}
            muted={muted}
            playsInline
            // The viewer's own video ends its story; previews loop.
            loop={!videoRef}
            preload="auto"
            onLoadedMetadata={(e) => {
              const v = e.currentTarget;
              fitMedia(v, v.videoWidth, v.videoHeight);
            }}
            onLoadStart={fromVideo}
            onWaiting={fromVideo}
            onCanPlay={fromVideo}
            onPlaying={fromVideo}
            onSeeked={fromVideo}
            onError={failed}
          />
        ) : (
          <>
            {/* Near the frame's shape it fills it, else whole on black. */}
            {/* eslint-disable-next-line @next/next/no-img-element -- full-bleed, any size */}
            <img
              className="sv-media"
              src={story.media}
              alt={story.caption ?? ""}
              onLoad={fromImage}
              onError={failed}
            />
          </>
        )}
      </div>
    );
  }
  return (
    <Drawn
      story={story}
      style={story.style}
      onLoad={fromImage}
      onError={failed}
    />
  );
}

function Drawn({
  story,
  style,
  onLoad,
  onError,
}: {
  story: Story;
  style: StoryStyle;
  onLoad: (e: SyntheticEvent<HTMLImageElement>) => void;
  onError: () => void;
}) {
  const t = useT("stories.style");
  const locale = useLocale() as Locale;
  const product = story.products[0];
  const kicker =
    style === "deal" && product?.discountPct
      ? t("deal", { pct: formatNumber(product.discountPct, locale) })
      : style === "few" && product
        ? t("few", { count: product.stock })
        : style === "pick" && product?.rating.count
          ? t("pick", {
              rating: formatNumber(product.rating.avg, locale, {
                maximumFractionDigits: 1,
              }),
            })
          : // The product lost what the style needs since: say it plainly.
            t(
              style === "deal" || style === "few" || style === "pick"
                ? "spotlight"
                : style,
            );
  return (
    <div className="sv-art" style={{ background: toneOf(story) }}>
      <span className="sv-photo">
        {/* eslint-disable-next-line @next/next/no-img-element -- a cut-out photo at any size */}
        <img
          src={story.media}
          alt=""
          draggable={false}
          onLoad={onLoad}
          onError={onError}
        />
      </span>
      <span className="sv-kicker" data-solid={style === "deal" || undefined}>
        <Icon icon={ICONS[style]} size={14} />
        {kicker}
      </span>
      {product && (
        <>
          <p className="sv-headline">{product.title}</p>
          <span className="sv-price">
            {formatMoney(product.price, locale)}
            {product.oldPrice !== null && (
              <s>{formatMoney(product.oldPrice, locale)}</s>
            )}
          </span>
        </>
      )}
      {story.caption && <p className="sv-note">{story.caption}</p>}
    </div>
  );
}
