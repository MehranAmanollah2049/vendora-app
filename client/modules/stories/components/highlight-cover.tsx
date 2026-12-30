import Image from "next/image";

import { LogoMark } from "~/components/logo";

import type { Story } from "../types";
import { StoryFace } from "./story-face";

/** A highlight's round cover (PRD §4.26): its own image, else Vendora's mark,
 * else its cover story. Fills a round, positioned box. */
export function HighlightCover({
  image,
  story,
  mark,
  size,
}: {
  image: string | null;
  story?: Story | null;
  /** Vendora with no cover story picked: its logo is its mark. */
  mark?: boolean;
  /** The box's largest size, for the image. */
  size: number;
}) {
  if (image) {
    return (
      <Image
        src={image}
        alt=""
        fill
        sizes={`${size}px`}
        className="bg-background object-cover"
      />
    );
  }
  if (mark) return <LogoMark size={size} className="bg-brand size-full" />;
  return story ? <StoryFace story={story} muted /> : null;
}
