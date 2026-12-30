import Image from "next/image";

import { storeInitials } from "~/modules/stores/store-initials";

/** A brand's logo tile, twice as wide as tall (PRD §12.13): its one-color logo
 * on white inside a hairline frame, its initials on grey without one. The
 * logo sits in the middle band of a square file, so the tile shows the middle
 * half of it. */
export function BrandLogo({
  brand,
  size,
}: {
  brand: { name: string; logo: string | null };
  /** Its height. */
  size: number;
}) {
  const style = { width: size * 2, height: size, borderRadius: size * 0.28 };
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
      width={size * 6}
      height={size * 6}
      draggable={false}
      style={style}
      className="border-border shrink-0 border bg-white object-cover"
    />
  );
}
