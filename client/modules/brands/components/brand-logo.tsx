import Image from "next/image";

import { storeInitials } from "~/modules/stores/store-initials";

/** Width to height. */
const RATIO = 1.35;

/** A brand's logo (PRD §12.13): its one-color logo fitted in a fixed slot, no
 * frame, so the names beside it line up; its initials on grey without one.
 * `size` is its height, or [phone, desktop] heights, each matching the text
 * beside it. */
export function BrandLogo({
  brand,
  size,
}: {
  brand: { name: string; logo: string | null };
  size: number | [number, number];
}) {
  if (Array.isArray(size)) {
    return (
      <>
        <span className="flex shrink-0 md:hidden">
          <BrandLogo brand={brand} size={size[0]} />
        </span>
        <span className="hidden shrink-0 md:flex">
          <BrandLogo brand={brand} size={size[1]} />
        </span>
      </>
    );
  }
  const style = {
    width: size * RATIO,
    height: size,
    borderRadius: size * 0.28,
  };
  if (!brand.logo) {
    return (
      <span
        aria-hidden
        style={{ ...style, fontSize: size * 0.34 }}
        className="font-display bg-grouped text-ink-hover grid shrink-0 place-items-center font-bold"
      >
        {storeInitials(brand.name)}
      </span>
    );
  }
  return (
    <Image
      src={brand.logo}
      alt=""
      // Sharp on 3x phone screens.
      width={Math.round(size * RATIO * 3)}
      height={Math.round(size * 3)}
      draggable={false}
      style={{ width: style.width, height: size }}
      className="shrink-0 object-contain"
    />
  );
}
